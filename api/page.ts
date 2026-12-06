// Vercel 함수: GET /api/page?url=... 주소의 페이지를 걸러 돌려준다. 로직은 _lib/page.ts
import { pageHandler } from './_lib/page.js'

export default pageHandler
