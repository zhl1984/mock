export function truncateMessage(message: string, maxLength: number): string {
    const characters = Array.from(message);
    if (characters.length <= maxLength) return message;
    if (maxLength <= 3) return '.'.repeat(Math.max(0, maxLength));
    return `${characters.slice(0, maxLength - 3).join('')}...`;
}
