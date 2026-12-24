/** Errores de Supabase Auth, en palabras del usuario. */
const OTHER_BROWSER =
  'No se ha podido completar en este navegador. Hay que terminar en el mismo en el que se empezó.'
const EXPIRED = 'Ha caducado o ya se había usado. Vuelve a empezar.'
const TOO_MANY = 'Demasiados intentos. Espera un rato y vuelve a probar.'
const ALREADY_EXISTS =
  'Ese correo ya tiene cuenta. Inicia sesión, o entra con Google si la creaste así.'

const MESSAGES: Record<string, string> = {
  invalid_credentials:
    'El correo o la contraseña no son correctos. Si creaste la cuenta con Google, entra con ese botón.',
  user_already_exists: ALREADY_EXISTS,
  email_exists: ALREADY_EXISTS,
  weak_password: 'Esa contraseña es demasiado débil. Prueba con una más larga o menos común.',
  same_password: 'Es la misma contraseña que ya tenías. Escribe otra.',
  reauthentication_needed: 'Ha pasado demasiado tiempo. Pide otra vez recuperar la contraseña.',
  access_denied: 'No se ha completado el acceso con Google.',
  otp_expired: EXPIRED,
  flow_state_expired: EXPIRED,
  flow_state_not_found: EXPIRED,
  pkce_code_verifier_not_found: OTHER_BROWSER,
  bad_code_verifier: OTHER_BROWSER,
  over_email_send_rate_limit:
    'Se han enviado demasiados correos. Espera una hora y vuelve a probar.',
  over_request_rate_limit: TOO_MANY,
  signup_disabled: 'No hay ninguna cuenta con ese correo y el registro está cerrado.',
  email_provider_disabled: 'El acceso con contraseña está desactivado en el servidor.',
  email_not_confirmed: 'Falta confirmar el correo de esa cuenta. Mira tu bandeja de entrada.',
  email_address_invalid: 'Ese correo no es válido.',
  email_address_not_authorized:
    'Supabase no envía correos a esa dirección mientras el proyecto use su servicio de correo de prueba.',
}

/** Solo si el proyecto conserva la confirmacion por correo, que deberia estar apagada. */
export const CONFIRMATION_PENDING =
  'La cuenta está creada, pero hay que confirmarla con el correo que te hemos enviado.'

export function authMessage(error: { code?: string | undefined; name?: string }): string {
  if (error.name === 'AuthRetryableFetchError') {
    return 'No se ha podido contactar con el servidor. Comprueba la conexión.'
  }
  return MESSAGES[error.code ?? ''] ?? 'Algo ha fallado. Vuelve a intentarlo más tarde.'
}
