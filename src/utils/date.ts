export function toLocalDateKey(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function differenceInCalendarDays(
  dateKey: string,
  fromDate = new Date(),
): number {
  const [year, month, day] = dateKey.split('-').map(Number)
  const dueTimestamp = Date.UTC(year, month - 1, day)
  const fromTimestamp = Date.UTC(
    fromDate.getFullYear(),
    fromDate.getMonth(),
    fromDate.getDate(),
  )

  return Math.round((dueTimestamp - fromTimestamp) / 86_400_000)
}
