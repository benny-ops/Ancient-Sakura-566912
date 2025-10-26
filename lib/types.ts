export interface User {
  id: number;
  email: string;
  password: string;
  name?: string;
  created_at: Date;
}

export interface Todo {
  id: number;
  user_id: number;
  title: string;
  completed: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface TodoInput {
  title: string;
  completed?: boolean;
}
