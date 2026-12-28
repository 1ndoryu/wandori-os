/* wandori.os — Reset Password Page
 * [297A-13] Destino del enlace de recuperación enviado por correo: lee el
 * token de un solo uso, pide la nueva contraseña y la confirma contra
 * POST /api/auth/password-reset/confirm (mín. 8 caracteres, regla del
 * backend en ConfirmPasswordResetRequest). Análoga a verify-email.ts. */

import { createEl } from '../utils/dom';
import { marcarEstiloVst } from '../core/vst';
import { createInput } from '../components/ui/input';
import { AuthService } from '../services';
import { showToast } from '../components/ui/toast';
import { safeClick, safeRun } from '../utils/safe-async';
import type { RenderContext } from '../core/lifecycle';

const MIN_PASSWORD = 8;

interface CamposPassword {
  token: string;
  passwordInput: HTMLInputElement | null;
  confirmationInput: HTMLInputElement | null;
  submit: HTMLButtonElement;
  mostrarError: (texto: string) => void;
  signal: AbortSignal;
}

async function guardarPassword(campos: CamposPassword): Promise<void> {
  const { token, passwordInput, confirmationInput, submit, mostrarError, signal } = campos;
  const password = passwordInput?.value ?? '';
  const confirmation = confirmationInput?.value ?? '';
  if (!token) return;
  if (password.length < MIN_PASSWORD) {
    mostrarError('la contraseña debe tener al menos ' + MIN_PASSWORD + ' caracteres');
    return;
  }
  if (password !== confirmation) {
    mostrarError('las contraseñas no coinciden');
    return;
  }
  submit.disabled = true;
  submit.textContent = 'guardando…';
  const result = await safeRun(AuthService.resetPassword(token, password), 'no se pudo restablecer la contraseña');
  if (signal.aborted) return;
  submit.disabled = false;
  submit.textContent = 'guardar contraseña';
  if (!result.ok) {
    mostrarError('el enlace es inválido o ya fue usado; solicita uno nuevo.');
    return;
  }
  mostrarError('contraseña actualizada. ya puedes iniciar sesión con la nueva.');
  showToast('contraseña actualizada');
  if (passwordInput) passwordInput.value = '';
  if (confirmationInput) confirmationInput.value = '';
}

export function renderResetPassword(ctx: RenderContext): HTMLElement {
  const container = marcarEstiloVst(createEl('section', {
    className: 'account-app',
    ariaLabel: 'Restablecer contraseña',
  }));

  const token = new URLSearchParams(window.location.search).get('token') ?? '';
  const title = createEl('h1', { className: 'account-app__title', textContent: 'restablecer contraseña' });
  const message = createEl('p', {
    className: 'account-app__message',
    textContent: 'elige una contraseña nueva para tu cuenta.',
  });
  const feedback = createEl('p', {
    className: 'account-app__feedback',
    role: 'status',
    textContent: '',
  });
  feedback.hidden = true;

  const passwordField = createInput({ label: 'nueva contraseña', type: 'password', placeholder: 'Nueva contraseña', required: true });
  const passwordInput = passwordField.querySelector<HTMLInputElement>('input');
  const confirmationField = createInput({ label: 'confirmar contraseña', type: 'password', placeholder: 'Confirmar contraseña', required: true });
  const confirmationInput = confirmationField.querySelector<HTMLInputElement>('input');

  const submit = createEl('button', {
    className: 'boton boton-con-icono account-app__action',
    type: 'button',
    textContent: 'guardar contraseña',
    'aria-label': 'Guardar la nueva contraseña',
  });
  const form = createEl('div', {
    className: 'account-app__form',
    role: 'form',
    ariaLabel: 'Restablecer contraseña',
  }, passwordField, confirmationField, feedback, submit);
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') submit.click();
  });

  const actions = createEl('div', { className: 'account-app__actions' });
  const openCuenta = createEl('button', {
    className: 'boton boton-con-icono account-app__action',
    type: 'button',
    textContent: 'ir a iniciar sesión',
    'aria-label': 'Ir a iniciar sesión',
  });
  openCuenta.addEventListener('click', () => {
    window.location.href = '/login';
  });
  actions.append(openCuenta);

  const mostrarError = (texto: string): void => {
    feedback.textContent = texto;
    feedback.hidden = false;
  };

  if (!token) {
    submit.disabled = true;
    mostrarError('enlace incompleto: falta el token de recuperación. solicita uno nuevo desde «recuperar acceso».');
  }

  submit.addEventListener('click', safeClick(() => guardarPassword({
    token, passwordInput, confirmationInput, submit, mostrarError, signal: ctx.signal,
  })));

  ctx.signal.addEventListener('abort', () => container.replaceChildren(), { once: true });
  container.append(title, message, form, actions);
  return container;
}