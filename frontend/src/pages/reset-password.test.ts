/* [297A-13] Página de recuperación: consume ?token= y confirma la nueva
 * contraseña. Patrón DOM de account-view.test.ts (AbortController + spy). */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../services';
import { renderResetPassword } from './reset-password';

function mount(token: string | null): { element: HTMLElement; controller: AbortController } {
  history.replaceState(null, '', token === null ? '/reset-password' : '/reset-password?token=' + token);
  const controller = new AbortController();
  return { element: renderResetPassword({ signal: controller.signal }), controller };
}

function fields(element: HTMLElement): { password: HTMLInputElement; confirmation: HTMLInputElement; submit: HTMLButtonElement } {
  const inputs = element.querySelectorAll<HTMLInputElement>('input[type="password"]');
  const submit = element.querySelector<HTMLButtonElement>('[aria-label="Guardar la nueva contraseña"]');
  if (!inputs[0] || !inputs[1] || !submit) throw new Error('formulario no montado');
  return { password: inputs[0], confirmation: inputs[1], submit };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  history.replaceState(null, '', '/');
});

describe('renderResetPassword', () => {
  it('sin token avisa del enlace incompleto y no envía', () => {
    const reset = vi.spyOn(AuthService, 'resetPassword');
    const { element } = mount(null);
    const { password, confirmation, submit } = fields(element);
    password.value = 'clave-nueva-1';
    confirmation.value = 'clave-nueva-1';
    submit.click();

    expect(element.querySelector('.account-app__feedback')?.textContent).toContain('enlace incompleto');
    expect(reset).not.toHaveBeenCalled();
  });

  it('valida mínimo de 8 y coincidencia antes de llamar al servicio', () => {
    const reset = vi.spyOn(AuthService, 'resetPassword');
    const { element } = mount('token-valido-1234567890');
    const { password, confirmation, submit } = fields(element);

    password.value = 'corta';
    confirmation.value = 'corta';
    submit.click();
    expect(element.querySelector('.account-app__feedback')?.textContent).toContain('al menos 8 caracteres');

    password.value = 'clave-nueva-1';
    confirmation.value = 'clave-distinta';
    submit.click();
    expect(element.querySelector('.account-app__feedback')?.textContent).toContain('no coinciden');
    expect(reset).not.toHaveBeenCalled();
  });

  it('llama a AuthService.resetPassword con token y clave y confirma', async () => {
    const reset = vi.spyOn(AuthService, 'resetPassword').mockResolvedValue(undefined);
    const { element } = mount('token-valido-1234567890');
    const { password, confirmation, submit } = fields(element);
    password.value = 'clave-nueva-1';
    confirmation.value = 'clave-nueva-1';
    submit.click();

    await vi.waitFor(() => expect(reset).toHaveBeenCalledWith('token-valido-1234567890', 'clave-nueva-1'));
    await vi.waitFor(() => expect(element.textContent).toContain('contraseña actualizada'));
  });

  it('si el backend rechaza el token, muestra el error sin filtrar detalle', async () => {
    vi.spyOn(AuthService, 'resetPassword').mockRejectedValue(new Error('token inválido'));
    const { element } = mount('token-valido-1234567890');
    const { password, confirmation, submit } = fields(element);
    password.value = 'clave-nueva-1';
    confirmation.value = 'clave-nueva-1';
    submit.click();

    await vi.waitFor(() => expect(element.textContent).toContain('el enlace es inválido o ya fue usado'));
  });
});