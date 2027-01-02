/** Only pictures, without a letter or a digit: such a clue is shown large. */
const isPicture = (text: string) =>
  /\p{Extended_Pictographic}/u.test(text) && !/[\p{L}\p{N}]/u.test(text);

/** A clue as someone wrote it, in the direction of its own language. */
export const Clue = ({ text }: { text: string }) => (
  <bdi className={`pool-clue${isPicture(text) ? ' is-picture' : ''}`}>{text}</bdi>
);
