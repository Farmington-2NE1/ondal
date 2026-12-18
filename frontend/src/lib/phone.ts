const PHONE = /^01\d{9}$/

export const isPhone = (phone: string) => PHONE.test(phone)

export const onlyDigits = (text: string) => text.replace(/\D/g, '')

export const formatPhone = (phone: string) =>
  [phone.slice(0, 3), phone.slice(3, 7), phone.slice(7)].filter(Boolean).join('-')
