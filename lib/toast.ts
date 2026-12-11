'use client'

export interface ToastMsg {
  text: string
  undo?: () => void | Promise<void>
}

/** Show a short message at the bottom of the screen, optionally with an Undo button. */
export function toast(msg: ToastMsg) {
  window.dispatchEvent(new CustomEvent<ToastMsg>('app:toast', { detail: msg }))
}
