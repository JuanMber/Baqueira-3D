// DOM of the "Amigos" sheet, rebuilt from the controller's state on every change.
import { el } from './dom.js';

const spacedCode = (code) => `${code.slice(0, 4)} ${code.slice(4)}`;

function header(onClose) {
  return el('header', { className: 'friends__head' }, [
    el('div', {}, [
      el('p', { className: 'eyebrow', text: 'Grupo privado' }),
      el('h2', { className: 'friends__title', text: 'Amigos' }),
    ]),
    el('button', { className: 'icon-button', type: 'button', 'aria-label': 'Cerrar', text: '×', onClick: onClose }),
  ]);
}

const note = (text, className = 'friends__note') => el('p', { className, text });
const action = (text, onClick, variant = 'primary', disabled = false) =>
  el('button', { className: `friends__button friends__button--${variant}`, type: 'button', text, onClick, disabled });

function signedOutView(state, on) {
  return [
    note('Entra con tu cuenta de Google para ver a tu grupo en el mapa y compartir dónde estás.'),
    state.invite && note(`Te han invitado al grupo ${spacedCode(state.invite)}.`, 'friends__invite'),
    action('Entrar con Google', on.signIn, 'primary', state.busy),
  ];
}

function joinForm(state, on) {
  const input = el('input', {
    className: 'friends__code',
    name: 'code',
    placeholder: 'Código del grupo',
    'aria-label': 'Código del grupo',
    autocomplete: 'off',
    autocapitalize: 'characters',
    spellcheck: 'false',
    maxlength: '12',
  });
  const form = el('form', { className: 'friends__join' }, [input, action('Unirme', null, 'ghost', state.busy)]);
  form.lastChild.type = 'submit';
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    on.join(input.value);
  });
  return form;
}

function noGroupView(state, on) {
  if (state.invite) {
    return [
      note(`Te han invitado al grupo ${spacedCode(state.invite)}.`, 'friends__invite'),
      action('Unirme al grupo', () => on.join(state.invite), 'primary', state.busy),
    ];
  }
  return [
    note('Crea un grupo y pasa el enlace a tus amigos, o únete con el código que te hayan dado.'),
    action('Crear grupo', on.create, 'primary', state.busy),
    joinForm(state, on),
  ];
}

function shareToggle(state, on) {
  const input = el('input', { type: 'checkbox', role: 'switch', checked: state.sharing, disabled: state.busy });
  input.addEventListener('change', () => on.share(input.checked));
  return el('label', { className: 'friends__share' }, [
    input,
    el('span', { className: 'friends__share-text' }, [
      el('span', { className: 'friends__share-title', text: 'Compartir mi posición' }),
      el('span', {
        className: 'friends__share-note',
        text: state.paused
          ? 'En pausa: el GPS se ha apagado o estás fuera del mapa. Se reanuda al volver a abrir la app, o actívalo ahora.'
          : 'Solo dentro del mapa. Tu grupo ve tu última posición hasta medianoche o hasta que dejes de compartir. Con la app cerrada no se actualiza.',
      }),
    ]),
  ]);
}

function memberRow(member, on) {
  const disc = el('span', { className: 'avatar__disc', style: { '--avatar': member.color }, text: member.initials });
  const content = [
    disc,
    el('span', { className: 'row__text' }, [
      el('span', { className: 'row__name', text: member.name }),
      el('span', { className: 'row__detail', text: member.detail }),
    ]),
  ];
  const canFly = Boolean(member.point);
  return el('li', {}, [
    el(
      'button',
      {
        className: 'row friends__member',
        type: 'button',
        disabled: !canFly,
        dataset: { fresh: String(member.fresh) },
        onClick: canFly ? () => on.flyTo(member.point) : null,
      },
      content,
    ),
  ]);
}

function inGroupView(state, on) {
  const others = state.roster;
  return [
    el('div', { className: 'friends__group' }, [
      el('span', { className: 'friends__label', text: 'Código' }),
      el('strong', { className: 'friends__group-code', text: spacedCode(state.group) }),
      action(state.copied ? 'Enlace copiado' : 'Invitar', on.invite, 'ghost'),
    ]),
    state.invite && state.invite !== state.group &&
      el('div', { className: 'friends__invite' }, [
        el('span', { text: `Te han invitado al grupo ${spacedCode(state.invite)}.` }),
        action('Cambiar a ese grupo', on.switchToInvite, 'ghost', state.busy),
      ]),
    shareToggle(state, on),
    others.length === 0
      ? note('Aún no hay nadie más. Pulsa «Invitar» y envía el enlace.')
      : el('ul', { className: 'friends__list' }, others.map((member) => memberRow(member, on))),
    el('div', { className: 'friends__foot' }, [
      action('Salir del grupo', on.leave, 'link', state.busy),
      action('Cerrar sesión', on.signOut, 'link', state.busy),
    ]),
  ];
}

const VIEWS = {
  loading: () => [note('Conectando…')],
  signedOut: signedOutView,
  noGroup: noGroupView,
  inGroup: inGroupView,
};

/**
 * @param {HTMLElement} root
 * @param {object} state see createFriends
 * @param {Record<string, Function>} on action handlers
 */
export function renderFriendsSheet(root, state, on) {
  const children = [
    header(on.close),
    ...VIEWS[state.phase](state, on),
    state.error && el('p', { className: 'friends__error', role: 'alert', text: state.error }),
    state.user && state.phase === 'noGroup' &&
      el('div', { className: 'friends__foot' }, [
        el('span', { className: 'friends__label', text: state.user.name }),
        action('Cerrar sesión', on.signOut, 'link', state.busy),
      ]),
  ];
  root.replaceChildren(...children.filter(Boolean));
}
