export function pendingText(count: number): string {
  return count === 1 ? '1 cambio por subir' : `${String(count)} cambios por subir`
}
