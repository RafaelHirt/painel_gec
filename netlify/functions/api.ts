import { api } from '../../server/api.ts'
import { cloudStore } from '../../server/store.ts'

export default (request: Request) => api(request, cloudStore(), process.env)
export const config = { path: '/api/*' }
