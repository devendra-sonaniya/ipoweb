declare module "amphtml-validator" {
  export type ValidationError = { severity: "ERROR" | "WARNING" | "UNKNOWN_SEVERITY"; line: number; col: number; message: string; specUrl: string | null; code: string; params: string[] };
  export type ValidationResult = { status: "PASS" | "FAIL" | "UNKNOWN"; errors: ValidationError[] };
  export type Validator = { validateString(html: string, htmlFormat?: string): ValidationResult };
  const amphtmlValidator: { getInstance(validatorJs?: string): Promise<Validator> };
  export default amphtmlValidator;
}
