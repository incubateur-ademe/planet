import type BigNumber from 'bignumber.js'
import { toBig } from '../domain/big-number.ts'

// Source : choix de conception, non validé : sans décarbonation saisie, le facteur d'émission reste constant
const NO_DECARBONATION: BigNumber = toBig('0')

export { NO_DECARBONATION }
