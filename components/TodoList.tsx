"use client";

import { useState, useEffect } from "react";
import type { Todo, TodoStatus } from "@/lib/types";

interface ExtractedTodo {
  title: string;
  description?: string;
  status?: string;
  selected?: boolean;
}

export default function TodoList() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [newTodo, setNewTodo] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [extractedTodos, setExtractedTodos] = useState<ExtractedTodo[]>([]);
  const [showHeicWarning, setShowHeicWarning] = useState(false);

  useEffect(() => {
    fetchTodos();
  }, []);

  const fetchTodos = async () => {
    try {
      const response = await fetch("/api/todos");
      if (response.ok) {
        const data = await response.json();
        setTodos(data.todos);
      } else {
        setError("Failed to fetch todos");
      }
    } catch (err) {
      setError("An error occurred while fetching todos");
    } finally {
      setLoading(false);
    }
  };

  const addTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTodo.trim()) return;

    try {
      const response = await fetch("/api/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTodo,
          description: newDescription,
          status: "not started",
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setTodos([data.todo, ...todos]);
        setNewTodo("");
        setNewDescription("");
      } else {
        setError("Failed to add todo");
      }
    } catch (err) {
      setError("An error occurred while adding todo");
    }
  };

  const updateTodoStatus = async (id: number, status: TodoStatus) => {
    try {
      const response = await fetch(`/api/todos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      if (response.ok) {
        const data = await response.json();
        setTodos(todos.map((todo) => (todo.id === id ? data.todo : todo)));
      } else {
        setError("Failed to update todo");
      }
    } catch (err) {
      setError("An error occurred while updating todo");
    }
  };

  const startEditing = (todo: Todo) => {
    setEditingId(todo.id);
    setEditTitle(todo.title);
    setEditDescription(todo.description || "");
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditTitle("");
    setEditDescription("");
  };

  const saveEdit = async (id: number) => {
    try {
      const response = await fetch(`/api/todos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          description: editDescription,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setTodos(todos.map((todo) => (todo.id === id ? data.todo : todo)));
        cancelEditing();
      } else {
        setError("Failed to update todo");
      }
    } catch (err) {
      setError("An error occurred while updating todo");
    }
  };

  const deleteTodo = async (id: number) => {
    try {
      const response = await fetch(`/api/todos/${id}`, {
        method: "DELETE",
      });

      if (response.ok) {
        setTodos(todos.filter((todo) => todo.id !== id));
      } else {
        setError("Failed to delete todo");
      }
    } catch (err) {
      setError("An error occurred while deleting todo");
    }
  };

  const getStatusColor = (status: TodoStatus) => {
    switch (status) {
      case "not started":
        return "bg-gray-100 text-gray-800 border-gray-300";
      case "in progress":
        return "bg-blue-100 text-blue-800 border-blue-300";
      case "completed":
        return "bg-green-100 text-green-800 border-green-300";
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset states
    setShowHeicWarning(false);
    setError("");
    setExtractedTodos([]);

    setUploadingPhoto(true);

    try {
      const formData = new FormData();
      formData.append("image", file);

      const response = await fetch("/api/textract", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.error === "HEIC_FORMAT") {
          setShowHeicWarning(true);
          setError(data.message);
        } else {
          setError(data.error || "Failed to process image");
        }
        return;
      }

      if (data.todos && data.todos.length > 0) {
        // Initialize all extracted todos with selected=true
        setExtractedTodos(data.todos.map((todo: ExtractedTodo) => ({ ...todo, selected: true })));
      } else {
        setError("No todos found in the image. Make sure the image contains a clear table or list.");
      }
    } catch (err) {
      setError("An error occurred while processing the image");
    } finally {
      setUploadingPhoto(false);
      // Reset the file input
      e.target.value = "";
    }
  };

  const addExtractedTodos = async () => {
    const selectedTodos = extractedTodos.filter(todo => todo.selected);
    if (selectedTodos.length === 0) return;

    setLoading(true);
    const addedTodos: Todo[] = [];

    try {
      for (const extractedTodo of selectedTodos) {
        const response = await fetch("/api/todos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: extractedTodo.title,
            description: extractedTodo.description,
            status: extractedTodo.status || "not started",
          }),
        });

        if (response.ok) {
          const data = await response.json();
          addedTodos.push(data.todo);
        }
      }

      // Add all new todos to the beginning of the list
      setTodos([...addedTodos, ...todos]);
      setExtractedTodos([]);
      setError("");
    } catch (err) {
      setError("An error occurred while adding extracted todos");
    } finally {
      setLoading(false);
    }
  };

  const toggleExtractedTodo = (index: number) => {
    setExtractedTodos(
      extractedTodos.map((todo, i) =>
        i === index ? { ...todo, selected: !todo.selected } : todo
      )
    );
  };

  const updateExtractedTodo = (index: number, field: 'title' | 'description' | 'status', value: string) => {
    setExtractedTodos(
      extractedTodos.map((todo, i) =>
        i === index ? { ...todo, [field]: value } : todo
      )
    );
  };

  const toggleAllExtractedTodos = () => {
    const allSelected = extractedTodos.every(todo => todo.selected);
    setExtractedTodos(
      extractedTodos.map(todo => ({ ...todo, selected: !allSelected }))
    );
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center p-8">
        <div className="text-lg">Loading todos...</div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto p-6">
      <form onSubmit={addTodo} className="mb-6 bg-white p-6 rounded-lg shadow">
        <h3 className="text-lg font-semibold mb-4 text-gray-900">
          Create New Todo
        </h3>
        <div className="space-y-3">
          <input
            type="text"
            value={newTodo}
            onChange={(e) => setNewTodo(e.target.value)}
            placeholder="Title *"
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
            required
          />
          <textarea
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            placeholder="Description (optional)"
            rows={3}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 resize-none"
          />
          <button
            type="submit"
            className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
          >
            Add Todo
          </button>
        </div>
      </form>

      {/* Photo Upload Section */}
      <div className="mb-6 bg-white p-6 rounded-lg shadow">
        <h3 className="text-lg font-semibold mb-4 text-gray-900">
          📸 Scan Handwritten Todos
        </h3>
        <p className="text-sm text-gray-600 mb-4">
          Take a photo of your handwritten todo list or table and we'll automatically extract the tasks using AI.
        </p>
        <div className="flex items-center gap-3">
          <label className="flex-1">
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoUpload}
              className="hidden"
              disabled={uploadingPhoto}
            />
            <div
              className={`w-full px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-medium text-center cursor-pointer ${
                uploadingPhoto ? "opacity-50 cursor-not-allowed" : ""
              }`}
            >
              {uploadingPhoto ? "Processing..." : "📷 Take/Upload Photo"}
            </div>
          </label>
        </div>
        <p className="text-xs text-gray-500 mt-2">
          Supports JPEG and PNG. For best results, use a clear photo with good lighting.
        </p>
      </div>

      {/* HEIC Warning */}
      {showHeicWarning && (
        <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <h4 className="font-semibold text-yellow-900 mb-2">
            📱 iPhone Users: HEIC Format Not Supported
          </h4>
          <p className="text-sm text-yellow-800 mb-3">
            AWS Textract cannot process HEIC format images. Please convert to JPEG:
          </p>
          <div className="text-sm text-yellow-800 space-y-2">
            <p className="font-semibold">To change your camera settings (for future photos):</p>
            <ol className="list-decimal list-inside space-y-1 ml-2">
              <li>Open the Settings app</li>
              <li>Scroll down and tap "Camera"</li>
              <li>Tap "Formats"</li>
              <li>Select "Most Compatible" (saves as JPEG)</li>
            </ol>
            <p className="font-semibold mt-3">For existing photos:</p>
            <ol className="list-decimal list-inside space-y-1 ml-2">
              <li>Open Photos app and select the photo</li>
              <li>Tap the Share button</li>
              <li>Scroll down and tap "Save to Files"</li>
              <li>Choose JPEG format when saving</li>
            </ol>
          </div>
        </div>
      )}

      {/* Extracted Todos Preview */}
      {extractedTodos.length > 0 && (
        <div className="mb-6 bg-white p-6 rounded-lg shadow border-2 border-purple-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              ✨ Extracted Todos ({extractedTodos.filter(t => t.selected).length} of {extractedTodos.length} selected)
            </h3>
            <button
              onClick={toggleAllExtractedTodos}
              className="text-sm text-purple-600 hover:text-purple-800 font-medium"
            >
              {extractedTodos.every(todo => todo.selected) ? 'Deselect All' : 'Select All'}
            </button>
          </div>
          <p className="text-sm text-gray-600 mb-4">
            Edit the todos below, select which ones you want to add, then click "Add Selected" to save them to your list.
          </p>
          <div className="space-y-3 mb-4">
            {extractedTodos.map((todo, index) => (
              <div
                key={index}
                className={`flex items-start gap-3 p-4 rounded-lg border-2 transition-colors ${
                  todo.selected
                    ? 'bg-purple-50 border-purple-300'
                    : 'bg-gray-50 border-gray-200'
                }`}
              >
                <div className="flex items-start pt-3">
                  <input
                    type="checkbox"
                    checked={todo.selected}
                    onChange={() => toggleExtractedTodo(index)}
                    className="w-5 h-5 text-purple-600 rounded focus:ring-purple-500 focus:ring-2 cursor-pointer"
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <input
                    type="text"
                    value={todo.title}
                    onChange={(e) => updateExtractedTodo(index, 'title', e.target.value)}
                    placeholder="Title"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 text-gray-900 font-semibold"
                  />
                  <textarea
                    value={todo.description || ''}
                    onChange={(e) => updateExtractedTodo(index, 'description', e.target.value)}
                    placeholder="Description (optional)"
                    rows={2}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 text-gray-900 text-sm resize-none"
                  />
                  <div className="flex items-center gap-2">
                    <label className="text-sm font-medium text-gray-700">
                      Status:
                    </label>
                    <select
                      value={todo.status || 'not started'}
                      onChange={(e) => updateExtractedTodo(index, 'status', e.target.value)}
                      className={`px-3 py-1 border rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-500 ${getStatusColor(
                        (todo.status || 'not started') as TodoStatus
                      )}`}
                    >
                      <option value="not started">Not Started</option>
                      <option value="in progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-3">
            <button
              onClick={addExtractedTodos}
              disabled={extractedTodos.filter(t => t.selected).length === 0}
              className="flex-1 px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ✓ Add Selected ({extractedTodos.filter(t => t.selected).length}) to My Todos
            </button>
            <button
              onClick={() => setExtractedTodos([])}
              className="px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 bg-red-100 text-red-700 rounded-lg">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {todos.length === 0 ? (
          <p className="text-center text-gray-500 py-8">
            No todos yet. Add one above to get started!
          </p>
        ) : (
          todos.map((todo) => (
            <div
              key={todo.id}
              className="bg-white border border-gray-200 rounded-lg p-5 hover:shadow-md transition-shadow"
            >
              {editingId === todo.id ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
                  />
                  <textarea
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 resize-none"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => saveEdit(todo.id)}
                      className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                    >
                      Save
                    </button>
                    <button
                      onClick={cancelEditing}
                      className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <h4 className="text-lg font-semibold text-gray-900 mb-1">
                        {todo.title}
                      </h4>
                      {todo.description && (
                        <p className="text-gray-600 text-sm whitespace-pre-wrap">
                          {todo.description}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2 ml-4">
                      <button
                        onClick={() => startEditing(todo)}
                        className="px-3 py-1 text-blue-600 hover:bg-blue-50 rounded transition-colors text-sm"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => deleteTodo(todo.id)}
                        className="px-3 py-1 text-red-600 hover:bg-red-50 rounded transition-colors text-sm"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-sm font-medium text-gray-700">
                      Status:
                    </label>
                    <select
                      value={todo.status}
                      onChange={(e) =>
                        updateTodoStatus(todo.id, e.target.value as TodoStatus)
                      }
                      className={`px-3 py-1 border rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 ${getStatusColor(
                        todo.status
                      )}`}
                    >
                      <option value="not started">Not Started</option>
                      <option value="in progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>

      <div className="mt-6 text-center text-sm text-gray-600">
        {todos.length} {todos.length === 1 ? "todo" : "todos"} total •{" "}
        {todos.filter((t) => t.status === "not started").length} not started •{" "}
        {todos.filter((t) => t.status === "in progress").length} in progress •{" "}
        {todos.filter((t) => t.status === "completed").length} completed
      </div>
    </div>
  );
}
