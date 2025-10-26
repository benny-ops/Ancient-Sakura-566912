export interface User {
  id: number;
  email: string;
  password: string;
  name?: string;
  created_at: Date;
}

export type TodoStatus = 'not started' | 'in progress' | 'completed';

export interface Todo {
  id: number;
  user_id: number;
  title: string;
  description: string;
  status: TodoStatus;
  created_at: Date;
  updated_at: Date;
}

export interface TodoInput {
  title: string;
  description?: string;
  status?: TodoStatus;
}
