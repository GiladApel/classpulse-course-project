/** Reads a form's text fields by name; a missing one is ''. */
export const textFields = (form: HTMLFormElement) => {
  const data = new FormData(form);
  return (name: string): string => String(data.get(name) ?? '');
};
