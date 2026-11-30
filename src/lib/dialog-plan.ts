// How a confirm dialog lays out Alert-style buttons. Pure (node --test).
export type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
export type PlannedButton = DialogButton & { variant: 'primary' | 'secondary' | 'ghost' | 'destructive' };

/**
 * Alert.alert buttons → design-system buttons.
 * - cancel → ghost (text button), always last in a stacked layout / first (left) in a row
 * - destructive → danger
 * - the last non-cancel, non-destructive button → primary (the one yellow CTA); other defaults → secondary
 * Two short buttons sit in a row; long labels or three+ buttons stack with the primary on top. No buttons → "확인".
 */
export function planDialogButtons(buttons: DialogButton[] | undefined): { layout: 'row' | 'column'; buttons: PlannedButton[]; cancel: DialogButton | null } {
  const list = buttons?.length ? buttons : [{ text: '확인' }];
  const cancel = list.find(b => b.style === 'cancel') ?? null;
  const actions = list.filter(b => b.style !== 'cancel');
  const primaryIndex = (() => { for (let i = actions.length - 1; i >= 0; i--) if (actions[i].style !== 'destructive') return i; return -1; })();
  const planned: PlannedButton[] = actions.map((b, i) => ({ ...b, variant: b.style === 'destructive' ? 'destructive' : i === primaryIndex ? 'primary' : 'secondary' }));
  const cancelPlanned: PlannedButton[] = cancel ? [{ ...cancel, variant: 'ghost' }] : [];
  // Two buttons share a row only when both labels fit (~91dp of text each on a 360dp phone): long Korean labels
  // such as "확인했어요, 분석하기" stack instead of wrapping (F-12).
  const lengths = list.map(b => Array.from(b.text).length);
  const fitsRow = list.length <= 2 && Math.max(...lengths) <= 6 && lengths.reduce((a, n) => a + n, 0) <= 11;
  const layout = fitsRow ? 'row' : 'column';
  // Stacked: the primary CTA on top, then secondary, destructive, and cancel last.
  const rank = { primary: 0, secondary: 1, destructive: 2, ghost: 3 } as const;
  const stacked = [...planned].sort((x, y) => rank[x.variant] - rank[y.variant]);
  return { layout, buttons: layout === 'row' ? [...cancelPlanned, ...planned] : [...stacked, ...cancelPlanned], cancel };
}
