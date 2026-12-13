import { ownerHandler } from '../../../utils/ownerHandler.js'
import { listShareVisits } from '../../../services/shares.js'

export default ownerHandler((event, db) => listShareVisits(db))
