// Contracts for admin form management (api/forms).

export interface FormMetadata {
  formId: number;
  formName: string;
  description: string | null;
  version: string | null;
  htmlFile: string | null;
  isActive: boolean;
  createdDate: string;
  createdBy: number | null;
}

export interface UpdateFormRequest {
  formName: string;
  description?: string | null;
  isActive: boolean;
}
