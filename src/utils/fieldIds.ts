/** Links a form control to its hint or error message for assistive technology. */
export function getFieldDescriptionId(htmlFor: string, hasError: boolean, hasHint: boolean): string | undefined {
  if (hasError) return `${htmlFor}-error`;
  return hasHint ? `${htmlFor}-hint` : undefined;
}
