/** The cookie that remembers a user's choice to blur money figures on the dashboard: one per user, so a shared computer keeps each person's own. */
export const hideAmountsCookie = (userId: string | number) => `dm-hide-amounts-${userId}`;
