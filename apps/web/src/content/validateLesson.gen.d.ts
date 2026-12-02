// Types for the generated standalone validator (scripts/build-lesson-validator.mjs).
export interface ValidationError {
  instancePath: string
  message?: string
}
declare const validate: ((data: unknown) => boolean) & { errors?: ValidationError[] | null }
export default validate
