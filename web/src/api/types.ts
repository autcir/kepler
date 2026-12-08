export interface User {
  id: string;
  email: string;
  created_at: string;
}

export interface Organization {
  id: string;
  name: string;
  created_at: string;
}

export interface AuthResponse {
  user: User;
  organization: Organization;
  role: string;
  token: string;
}

export interface CurrentUserResponse {
  user: User;
  organization: Organization;
  role: string;
}

export interface Project {
  id: string;
  organization_id: string;
  name: string;
  created_at: string;
}

export interface ProjectListResponse {
  items: Project[];
}

export interface Run {
  id: string;
  project_id: string;
  goal: string;
  status: string;
  current_round: number;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  run_id: string;
  agent: string;
  title: string;
  status: string;
  depends_on: string[];
  acceptance_criteria: string;
  result_summary: string | null;
  created_at: string;
  updated_at: string;
  priority: number;
}

export interface RunNode {
  run: Run;
  agents: { agent: string; tasks: Task[] }[];
  event_count: number;
  memory_count: number;
}

export interface ProjectTree {
  project_id: string;
  runs: RunNode[];
}

export interface CreateTaskPayload {
  agent: string;
  title: string;
  depends_on?: string[];
  acceptance_criteria: string;
  priority?: number;
}

export type TaskBoardColumn = 'pending' | 'running' | 'blocked' | 'done';

export interface ApiError {
  code: string;
  message: string;
}
