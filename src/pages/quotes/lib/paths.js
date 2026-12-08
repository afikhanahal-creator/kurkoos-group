/** The screens' addresses. Staff screens live under /admin/quotes; a customer's link is /q/<token>. */
export const BASE = '/admin/quotes'
export const Q = (path = '') => `${BASE}${path}`
export const sharedUrl = (token) => `${window.location.origin}/q/${token}`
