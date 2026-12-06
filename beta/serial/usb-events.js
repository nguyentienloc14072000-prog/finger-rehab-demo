// A reader identifies the most recent state it received. Status participates
// so an unchanged sequence still wakes the page at the freshness deadline.
export function usbCursor(packet) {
  return packet.epoch + ':' + (packet.samples.at(-1)?.seq ?? -1) + ':' + packet.status;
}

export function usbEvents(snapshot) {
  const pending = new Set();
  function notify() {
    for (const finish of [...pending]) finish();
  }
  function wait(cursor, signal) {
    const packet = snapshot();
    if (signal.aborted || !cursor || cursor !== usbCursor(packet) || pending.size >= 32)
      return Promise.resolve(packet);
    const newest = packet.samples.at(-1);
    const fresh = packet.status === 'receiving' || packet.status === 'saturation';
    const untilStale = fresh ? newest.ms + packet.staleMs + 1 - packet.now : Infinity;
    return new Promise(resolve => {
      const timer = setTimeout(finish, Math.max(1, Math.min(untilStale, 1500)));
      function finish() {
        clearTimeout(timer);
        signal.removeEventListener('abort', finish);
        pending.delete(finish);
        resolve(snapshot());
      }
      pending.add(finish);
      signal.addEventListener('abort', finish, {once:true});
    });
  }
  return {notify, wait};
}
