# External recognition feeds

Use `createRecognitionAdapter` when your application already has an authorized
provider for Chapter recognition. This is not a BNI Connect endpoint. The
adapter makes no network calls itself and does not share the client's session.

```ts
import { createRecognitionAdapter, type RecognitionRequest } from '@bytebot/bni-connect-sdk';
import { z } from 'zod';

// Implement this in your backend. Authorize each read, reject failed
// requests and return the decoded JSON, not the HTTP response.
declare function read(request: RecognitionRequest): Promise<unknown>;

const feed = createRecognitionAdapter('example', read, {
  member: z.object({ count: z.number() }),
  birthday: z.object({ day: z.number() }),
});
const recognition = await feed.recognition();
const birthdays = await feed.birthdays('2028-02-29');
```

For a `recognition` request, return `{ ok: true, chapterId, members }`.
For `birthdays`, return `{ ok: true, chapterId, start, birthdays }` with the
requested ISO calendar date. Both methods return the parsed array. Replace
the example row schemas with synchronous schemas for your provider.
Mismatched Chapter IDs, unexpected start dates and invalid responses throw
`BniSchemaValidationError`. Provider errors propagate rather than becoming
empty results.
