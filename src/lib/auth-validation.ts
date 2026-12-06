export const OWNER_REGISTRATION_NUMBER = "DS308308";
export const OWNER_ACCOUNT_EMAIL = "atiqpro63@gmail.com";

export function cleanEmail(value: string) { return value.trim().toLowerCase(); }
export function cleanRegistration(value: string) { return value.trim().toUpperCase(); }
export function isStandardRegistrationNumber(value: string) { return /^20\d{2}-[A-Z]{2,3}-\d{3}$/.test(value); }
export function expectedStudentEmail(value: string) { return `${value.replaceAll("-", "").toLowerCase()}@student.uet.edu.pk`; }
export function isOwnerRegistrationRequest(registrationNo: string, email: string) {
  return registrationNo === OWNER_REGISTRATION_NUMBER && cleanEmail(email) === OWNER_ACCOUNT_EMAIL;
}
export function isAllowedSignInEmail(email: string) {
  const normalized = cleanEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}
export function isValidRegistrationRequest(registrationNo: string, email: string) {
  return (isStandardRegistrationNumber(registrationNo) && cleanEmail(email) === expectedStudentEmail(registrationNo))
    || isOwnerRegistrationRequest(registrationNo, email);
}
export function shouldCreateUserForRegistration(registrationNo: string) {
  return isStandardRegistrationNumber(registrationNo);
}
