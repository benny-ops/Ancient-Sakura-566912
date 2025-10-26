import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { query } from "@/lib/db";
import type { TodoInput } from "@/lib/types";

// GET all todos for the authenticated user
export async function GET() {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const result = await query(
      "SELECT id, title, description, status, created_at, updated_at FROM todos WHERE user_id = $1 ORDER BY created_at DESC",
      [session.user.id]
    );

    return NextResponse.json({ todos: result.rows });
  } catch (error) {
    console.error("Error fetching todos:", error);
    return NextResponse.json(
      { error: "Failed to fetch todos" },
      { status: 500 }
    );
  }
}

// POST create a new todo
export async function POST(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body: TodoInput = await request.json();

    if (!body.title || body.title.trim() === "") {
      return NextResponse.json(
        { error: "Title is required" },
        { status: 400 }
      );
    }

    const result = await query(
      "INSERT INTO todos (user_id, title, description, status) VALUES ($1, $2, $3, $4) RETURNING id, title, description, status, created_at, updated_at",
      [
        session.user.id,
        body.title.trim(),
        body.description?.trim() || "",
        body.status || "not started",
      ]
    );

    return NextResponse.json({ todo: result.rows[0] }, { status: 201 });
  } catch (error) {
    console.error("Error creating todo:", error);
    return NextResponse.json(
      { error: "Failed to create todo" },
      { status: 500 }
    );
  }
}
