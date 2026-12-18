export const isPhone = (phone: string) => /^\d{11}$/.test(phone)

export const onlyDigits = (text: string) => text.replace(/\D/g, '')

export const formatPhone = (phone: string) =>
  [phone.slice(0, 3), phone.slice(3, 7), phone.slice(7)].filter(Boolean).join('-')
