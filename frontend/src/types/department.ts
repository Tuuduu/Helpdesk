export interface DepartmentResponse {
  id: string;
  name: string;
  userCount: number;
  createdAt: string;
}

export interface CreateDepartmentRequest {
  name: string;
}

export interface UpdateDepartmentRequest {
  name: string;
}
