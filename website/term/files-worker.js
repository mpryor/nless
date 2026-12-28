// Makes the two large files away from the page, so that it stays smooth meanwhile.
import { accessLog, usersCsv } from './data.js';
onmessage = ({ data: rows }) => {
  for (const [path, make] of [['/access.log', accessLog], ['/users.csv', usersCsv]]) {
    const bytes = make(rows);
    postMessage({ path, bytes }, [bytes.buffer]);
  }
};
