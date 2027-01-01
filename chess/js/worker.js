import { Searcher } from './engine.js';
import { probe } from './tablebase.js';

const searcher = new Searcher();
onmessage = ({ data }) => {
  const { id, kind, fen, options } = data;
  const result = kind === 'probe' ? probe(fen) : searcher.analyse(fen, options);
  postMessage({ id, result });
};
