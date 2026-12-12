import { GEN, type TexName } from './Pigments';

self.onmessage = (event: MessageEvent<TexName[]>) => {
  const fields = event.data.map(name => {
    const { w, h, d } = GEN[name]();
    return [name, { w, h, d }] as const;
  });
  self.postMessage(fields, { transfer: fields.map(([, b]) => b.d.buffer) });
};
