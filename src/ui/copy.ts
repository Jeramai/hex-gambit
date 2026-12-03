export const copyText = async (text: string, field: HTMLInputElement): Promise<boolean> => {
  field.select()
  const viaClipboard = await (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(
    () => true,
    () => false,
  )
  return viaClipboard || document.execCommand('copy')
}
