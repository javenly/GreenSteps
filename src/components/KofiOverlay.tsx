import { useEffect } from 'react';
import { mount } from 'tipjar';
import 'tipjar/style.css';
import { KOFI_URL, USE_KOFI } from '../lib/native';

export function KofiOverlay() {
  useEffect(() => {
    if (!USE_KOFI) return;
    const { destroy } = mount({
      href: KOFI_URL,
      label: 'Support us on Ko-fi',
      description: 'this project on Ko-fi',
      icon: 'coffee',
      position: 'bottom-right',
      newTab: true,
    });
    return destroy;
  }, []);

  return null;
}
