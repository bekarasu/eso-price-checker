/** TTC wants a person to confirm. The app never tries to answer for the user. */
export default class CaptchaError extends Error {
  constructor(readonly url: string) {
    super('TTC asks for a captcha');
  }
}
