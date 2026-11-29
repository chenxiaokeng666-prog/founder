import {Button} from '@astryxdesign/core/Button';
import {Text} from '@astryxdesign/core/Text';
import {ResizeHandle, useResizable} from '@astryxdesign/core/Resizable';

// A monitor you pull in from one edge, built from Astryx's own resize hook and handle.
// Drag the grip toward the middle to open it; drag it back, double-click it or press the tab to close it.
const FIRST = {top: true, left: true}; // panel comes before its handle in the layout
const DEFAULT = {top: 230, bottom: 260, left: 440, right: 440};

export default function EdgePanel({edge, title, summary, children}) {
  const horizontal = edge === 'left' || edge === 'right';
  const r = useResizable({defaultSize: DEFAULT[edge], minSize: 200, maxSize: horizontal ? 720 : 480, collapsible: true, defaultIsCollapsed: true});
  const handle = <ResizeHandle key="h" direction={horizontal ? 'horizontal' : 'vertical'} resizable={r} isReversed={!FIRST[edge]} hasDivider label={'Resize ' + title} />;
  const tab = <div key="t" className={'edge-tab edge-tab-' + edge}><Button label={title} size="sm" variant="ghost" aria-expanded={!r.isCollapsed}
    onClick={() => (r.isCollapsed ? r.expand() : r.collapse())} endContent={horizontal ? undefined : <Text type="supporting" color="secondary">{summary}</Text>} /></div>;
  const panel = !r.isCollapsed && <section key="p" className={'edge edge-' + edge} aria-label={title} style={horizontal ? {width: r.size} : {height: r.size}}>{children}</section>;
  return <div className={'edge-wrap edge-wrap-' + edge}>{FIRST[edge] ? [tab, panel, handle] : [handle, panel, tab]}</div>;
}
