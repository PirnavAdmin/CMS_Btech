const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })

export const subscriptionToday = () => calendar.format(new Date())
export const pastDateMessage = 'Past dates are not allowed. Select today or a future date.'
