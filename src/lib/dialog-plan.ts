// How a confirm dialog lays out Alert-style buttons. Pure (node --test).
export type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
export type PlannedButton = DialogButton & { variant: 'primary' | 'secondary' | 'ghost' | 'destructive' };

/**
 * Alert.alert buttons → design-system buttons.
 * - cancel → ghost (text button), always last in a stacked layout / first (left) in a row
 * - destructive → danger
 * - the last non-cancel, non-destructive button → primary (the one yellow CTA); other defaults → secondary
 * Two buttons sit in a row; three or more stack vertically. No buttons → a single "확인".
 */
export function planDialogButtons(buttons: DialogButton[] | undefined): { layout: 'row' | 'column'; buttons: PlannedButton[]; cancel: DialogButton | null } {
  const list = buttons?.length ? buttons : [{ text: '확인' }];
  const cancel = list.find(b => b.style === 'cancel') ?? null;
  const actions = list.filter(b => b.style !== 'cancel');
  const primaryIndex = (() => { for (let i = actions.length - 1; i >= 0; i--) if (actions[i].style !== 'destructive') return i; return -1; })();
  const planned: PlannedButton[] = actions.map((b, i) => ({ ...b, variant: b.style === 'destructive' ? 'destructive' : i === primaryIndex ? 'primary' : 'secondary' }));
  const cancelPlanned: PlannedButton[] = cancel ? [{ ...cancel, variant: 'ghost' }] : [];
  const layout = list.length <= 2 ? 'row' : 'column';
  return { layout, buttons: layout === 'row' ? [...cancelPlanned, ...planned] : [...planned, ...cancelPlanned], cancel };
}
