import type { KeyboardEvent, MouseEvent } from 'react';

/**
 * Props that make a non-button element behave like one: focusable, and
 * activated by click, Enter or Space. Used for scene controls that must keep
 * their custom look (power buttons, delete badges, the Next marker).
 */
export function pressable(onPress: () => void, enabled = true) {
  return {
    role: 'button' as const,
    tabIndex: enabled ? 0 : -1,
    'aria-disabled': enabled ? undefined : true,
    onClick: (e: MouseEvent) => {
      e.stopPropagation();
      if (enabled) onPress();
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      e.stopPropagation();
      if (enabled) onPress();
    },
  };
}
