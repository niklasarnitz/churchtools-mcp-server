type ContextKind = 'person' | 'address' | 'finance' | null

interface AnonymizationContext {
  kind: ContextKind
  personIndex?: number
  addressIndex?: number
  financeIndex?: number
}

const PERSON_DOMAIN_TYPES = new Set([
  'person',
  'externalPerson',
  'group_membership',
  'group_member',
  'group_member_history',
  'group_membership_history',
  'person_history',
])

const PERSON_NAME_KEYS = new Set([
  'firstName',
  'lastName',
  'birthName',
  'nickname',
  'title',
  'initials',
  'vorname',
  'nachname',
  'geburtsname',
  'spitzname',
  'titel',
  'initialen',
])

const PERSON_EMAIL_KEYS = new Set([
  'email',
  'emailadresse',
  'mail',
  'e-mail',
])

const PERSON_PHONE_KEYS = new Set([
  'mobile',
  'phonePrivate',
  'phoneWork',
  'fax',
  'telefonhandy',
  'telefonprivat',
  'telefongeschaeftlich',
  'handy',
  'telefon',
  'phone',
])

const PERSON_IMAGE_KEYS = new Set(['image', 'imageUrl', 'familyImageUrl'])

const PERSON_IDENTIFIER_KEYS = new Set(['guid', 'cmsUserId', 'optigemId'])

const PERSON_DATE_KEYS = new Set([
  'acceptedsecurity',
  'birthday',
  'date',
  'dateOfBaptism',
  'dateOfBelonging',
  'dateOfDeath',
  'dateOfEntry',
  'dateOfResign',
  'firstContact',
  'lastEditedDate',
  'lastLogin',
  'privacyPolicyAgreementDate',
  'updatedAt',
  'weddingDate',
  'geburtsdatum',
  'taufdatum',
  'eintrittsdatum',
  'austrittsdatum',
  'hochzeitsdatum',
  'sterbedatum',
  'erstkontakt',
  'datum',
])

const PERSON_LOCATION_KEYS = new Set([
  'addition',
  'addressAddition',
  'birthplace',
  'city',
  'country',
  'district',
  'latitude',
  'latitudeLoose',
  'longitude',
  'longitudeLoose',
  'placeOfBaptism',
  'street',
  'zip',
  'strasse',
  'plz',
  'ort',
  'stadt',
  'land',
  'hausnummer',
  'adresszusatz',
  'geburtsort',
  'taufort',
])

const PERSON_PRESERVE_STRING_KEYS = new Set([
  'acceptedType',
  'apiUrl',
  'color',
  'degreeOfRelationship',
  'domainIdentifier',
  'domainType',
  'frontendUrl',
  'icon',
  'module',
  'relationshipName',
  'groupMemberStatus',
  'groupMemberStatusId',
  'status',
  'roleName',
  'groupMemberRoleName',
  'role',
  'membershipStatus',
])

const ADDRESS_LOCATION_KEYS = new Set([
  'addition',
  'city',
  'country',
  'district',
  'latitude',
  'latitudeLoose',
  'longitude',
  'longitudeLoose',
  'postalcode',
  'street',
  'zip',
])

const ADDRESS_URL_KEYS = new Set(['markerUrl'])

const ADDRESS_PRESERVE_STRING_KEYS = new Set([
  'apiUrl',
  'color',
  'domainIdentifier',
  'domainType',
  'frontendUrl',
  'icon',
])

const FINANCE_TEXT_KEYS = new Set([
  'annotation',
  'city',
  'datevClientNumber',
  'datevConsultantNumber',
  'description',
  'documentNumber',
  'email',
  'identifier',
  'note',
  'personName',
  'phone',
  'postalCode',
  'purpose',
  'reason',
  'street',
  'transactionCode',
  'value',
])

const FINANCE_DATE_KEYS = new Set([
  'documentDate',
  'donationReceiptCreatedDate',
  'lastDonationDate',
  'lastDonationModifiedDate',
  'valuta',
])

const FINANCE_AMOUNT_KEYS = new Set([
  'amount',
  'balance',
  'budget',
  'budgetBalance',
  'budgetBalanceLastPeriod',
  'budgetLastPeriod',
  'cashDiscountAmount',
  'credit',
  'debit',
  'lastDonationAmount',
  'sum',
])

const FINANCE_PRESERVE_STRING_KEYS = new Set([
  'apiUrl',
  'color',
  'domainIdentifier',
  'domainType',
  'frontendUrl',
  'icon',
  'name',
])

export function anonymizeChurchToolsData(value: unknown): unknown {
  return new ChurchToolsDataAnonymizer().anonymize(value, { kind: null })
}

export function anonymizeNonJsonResponseBody(contentType: string): string {
  return `[anonymized ${contentType || 'response'} omitted because CHURCHTOOLS_ANONYMIZE_PERSONAL_DATA is enabled]`
}

class ChurchToolsDataAnonymizer {
  private readonly personAliases = new Map<string, number>()
  private readonly addressAliases = new Map<string, number>()
  private readonly financeAliases = new Map<string, number>()
  private nextPersonIndex = 1
  private nextAddressIndex = 1
  private nextFinanceIndex = 1
  private nextFallbackPersonIndex = 1
  private nextFallbackAddressIndex = 1
  private nextFallbackFinanceIndex = 1

  anonymize(value: unknown, parentContext: AnonymizationContext): unknown {
    if (Array.isArray(value)) {
      return value.map((entry) => this.anonymize(entry, parentContext))
    }

    if (!isRecord(value)) {
      return this.anonymizePrimitive(undefined, value, parentContext)
    }

    const context = this.resolveContext(value, parentContext)
    const anonymized: Record<string, unknown> = {}

    for (const [key, entry] of Object.entries(value)) {
      if (Array.isArray(entry) || isRecord(entry)) {
        anonymized[key] = this.anonymize(entry, context)
        continue
      }

      anonymized[key] = this.anonymizePrimitive(key, entry, context)
    }

    return anonymized
  }

  private resolveContext(
    value: Record<string, unknown>,
    parentContext: AnonymizationContext,
  ): AnonymizationContext {
    if (isPersonLikeRecord(value)) {
      if (shouldInheritPersonContext(value, parentContext)) {
        return parentContext
      }

      return {
        kind: 'person',
        personIndex: this.getPersonIndex(value),
      }
    }

    if (isFinanceLikeRecord(value)) {
      return {
        kind: 'finance',
        financeIndex: this.getFinanceIndex(value),
      }
    }

    if (isAddressLikeRecord(value)) {
      return {
        kind: 'address',
        addressIndex: this.getAddressIndex(value),
      }
    }

    return parentContext
  }

  private getPersonIndex(value: Record<string, unknown>): number {
    const aliasKeys = compact([
      buildDomainAlias(value),
      buildNumberAlias('id', value.id),
      buildNumberAlias('person', value.personId),
      buildNumericLikeAlias('id', value.domainIdentifier),
      buildStringAlias('guid', value.guid),
      buildStringAlias('email', value.email),
      buildNameAlias(value.firstName, value.lastName),
    ])

    if (aliasKeys.length === 0) {
      return this.nextFallbackPersonIndex++
    }

    return getOrCreateSharedAlias(this.personAliases, aliasKeys, () => this.nextPersonIndex++)
  }

  private getAddressIndex(value: Record<string, unknown>): number {
    const aliasKeys = compact([
      buildNumberAlias('id', value.id),
      buildDomainAlias(value),
      buildAddressAlias(value),
    ])

    if (aliasKeys.length === 0) {
      return this.nextFallbackAddressIndex++
    }

    return getOrCreateSharedAlias(this.addressAliases, aliasKeys, () => this.nextAddressIndex++)
  }

  private getFinanceIndex(value: Record<string, unknown>): number {
    const aliasKeys = compact([
      buildNumberAlias('id', value.id),
      buildNumberAlias('transaction', value.id),
      buildNumberAlias('transaction', value.transactionId),
      buildNumberAlias('splitTransaction', value.splitTransactionId),
      buildStringAlias('identifier', value.identifier),
      buildStringAlias('documentNumber', value.documentNumber),
      buildStringAlias('transactionCode', value.transactionCode),
      buildStringAlias('accountIdentifier', value.identifier),
      buildStringAlias('personName', value.personName),
    ])

    if (aliasKeys.length === 0) {
      return this.nextFallbackFinanceIndex++
    }

    return getOrCreateSharedAlias(this.financeAliases, aliasKeys, () => this.nextFinanceIndex++)
  }

  private anonymizePrimitive(
    key: string | undefined,
    value: unknown,
    context: AnonymizationContext,
  ): unknown {
    if (value === null || value === undefined) {
      return value
    }

    const globalMatch = anonymizeGlobalSensitivePrimitive(key, value)

    if (globalMatch.matched) {
      return globalMatch.value
    }

    if (context.kind === null) {
      return value
    }

    if (typeof value === 'string') {
      if (context.kind === 'person') {
        return this.anonymizePersonString(key, value, context.personIndex ?? 1)
      }

      if (context.kind === 'address') {
        return this.anonymizeAddressString(key, value, context.addressIndex ?? 1)
      }

      return this.anonymizeFinanceString(key, value, context.financeIndex ?? 1)
    }

    if (typeof value === 'number') {
      if (context.kind === 'person') {
        return this.anonymizePersonNumber(key, value, context.personIndex ?? 1)
      }

      if (context.kind === 'address') {
        return this.anonymizeAddressNumber(key, value, context.addressIndex ?? 1)
      }

      return this.anonymizeFinanceNumber(key, value, context.financeIndex ?? 1)
    }

    return value
  }

  private anonymizePersonString(key: string | undefined, value: string, index: number): string {
    if (!key) {
      return `Anonymized person value ${index}`
    }

    if (PERSON_PRESERVE_STRING_KEYS.has(key)) {
      return value
    }

    if (PERSON_NAME_KEYS.has(key)) {
      return personNameValue(key, index)
    }

    const lowerKey = key.toLowerCase()

    if (PERSON_EMAIL_KEYS.has(key) || lowerKey.includes('email') || lowerKey === 'mail') {
      return `person${index}@example.invalid`
    }

    if (
      PERSON_PHONE_KEYS.has(key) ||
      lowerKey.includes('phone') ||
      lowerKey.includes('telefon') ||
      lowerKey.includes('handy') ||
      lowerKey.includes('mobile') ||
      lowerKey.includes('fax')
    ) {
      return syntheticPhone(index)
    }

    if (PERSON_IMAGE_KEYS.has(key)) {
      return `https://anonymized.invalid/person/${index}/${key}`
    }

    if (PERSON_IDENTIFIER_KEYS.has(key)) {
      return syntheticIdentifier(key, index)
    }

    if (
      PERSON_DATE_KEYS.has(key) ||
      lowerKey.includes('date') ||
      lowerKey.includes('datum') ||
      lowerKey.includes('birthday')
    ) {
      return syntheticDate(value, index)
    }

    if (PERSON_LOCATION_KEYS.has(key)) {
      return addressValue(key, index)
    }

    return `Anonymized ${key} ${index}`
  }

  private anonymizePersonNumber(key: string | undefined, value: number, index: number): number {
    if (!key) {
      return value
    }

    if (key === 'age') {
      return 20 + (index % 35)
    }

    if (key === 'latitude' || key === 'latitudeLoose') {
      return syntheticCoordinate(index, 'latitude')
    }

    if (key === 'longitude' || key === 'longitudeLoose') {
      return syntheticCoordinate(index, 'longitude')
    }

    return value
  }

  private anonymizeAddressString(key: string | undefined, value: string, index: number): string {
    if (!key) {
      return `Anonymized address value ${index}`
    }

    if (ADDRESS_PRESERVE_STRING_KEYS.has(key)) {
      return value
    }

    if (key === 'name') {
      return `Address ${index}`
    }

    if (ADDRESS_LOCATION_KEYS.has(key)) {
      return addressValue(key, index)
    }

    if (ADDRESS_URL_KEYS.has(key)) {
      return `https://anonymized.invalid/address/${index}/${key}`
    }

    if (key.toLowerCase().includes('date')) {
      return syntheticDate(value, index)
    }

    return `Anonymized ${key} ${index}`
  }

  private anonymizeAddressNumber(key: string | undefined, value: number, index: number): number {
    if (!key) {
      return value
    }

    if (key === 'latitude' || key === 'latitudeLoose') {
      return syntheticCoordinate(index, 'latitude')
    }

    if (key === 'longitude' || key === 'longitudeLoose') {
      return syntheticCoordinate(index, 'longitude')
    }

    return value
  }

  private anonymizeFinanceString(key: string | undefined, value: string, index: number): string {
    if (!key) {
      return `Anonymized finance value ${index}`
    }

    if (FINANCE_PRESERVE_STRING_KEYS.has(key)) {
      return value
    }

    if (FINANCE_TEXT_KEYS.has(key)) {
      return financeTextValue(key, index)
    }

    if (FINANCE_DATE_KEYS.has(key) || key.toLowerCase().includes('date')) {
      return syntheticDate(value, index)
    }

    return value
  }

  private anonymizeFinanceNumber(key: string | undefined, value: number, index: number): number {
    if (!key) {
      return value
    }

    if (FINANCE_AMOUNT_KEYS.has(key)) {
      return syntheticFinanceAmount(index)
    }

    return value
  }
}

function isPersonLikeRecord(value: Record<string, unknown>): boolean {
  if (typeof value.domainType === 'string' && PERSON_DOMAIN_TYPES.has(value.domainType)) {
    return true
  }

  if ('editSecurityLevelForPerson' in value || 'securityLevelForPerson' in value) {
    return true
  }

  const hasName =
    typeof value.firstName === 'string' ||
    typeof value.lastName === 'string' ||
    typeof value.vorname === 'string' ||
    typeof value.nachname === 'string'

  if (hasName && 'id' in value) {
    return true
  }

  if (
    hasName &&
    ('personId' in value || 'guid' in value || 'email' in value || 'imageUrl' in value)
  ) {
    return true
  }

  if ('current' in value && 'previous' in value) {
    return true
  }

  if (
    ('personId' in value || 'person' in value) &&
    ('groupId' in value ||
      'groupMemberId' in value ||
      'memberId' in value ||
      'current' in value ||
      'previous' in value ||
      'groupMemberStatus' in value ||
      'groupMemberRoleId' in value)
  ) {
    return true
  }

  if ('groupMemberStatus' in value || 'groupMemberRoleId' in value) {
    return true
  }

  if (
    'fields' in value &&
    ('personId' in value || 'groupId' in value || 'groupMemberId' in value)
  ) {
    return true
  }

  return false
}

function isAddressLikeRecord(value: Record<string, unknown>): boolean {
  return (
    ('street' in value || 'zip' in value || 'city' in value || 'postalcode' in value) &&
    ('latitude' in value || 'longitude' in value || 'country' in value || 'district' in value || 'name' in value)
  )
}

function isFinanceLikeRecord(value: Record<string, unknown>): boolean {
  if (
    'amount' in value &&
    'documentDate' in value &&
    ('documentNumber' in value || 'note' in value || 'contraAccountId' in value)
  ) {
    return true
  }

  if (
    'personName' in value &&
    'purpose' in value &&
    'transactionCode' in value &&
    'valuta' in value
  ) {
    return true
  }

  if ('lastDonationAmount' in value && 'persons' in value) {
    return true
  }

  if (
    ('treasurer' in value || 'treasurerId' in value) &&
    ('email' in value || 'phone' in value || 'street' in value || 'postalCode' in value)
  ) {
    return true
  }

  if (
    'identifier' in value &&
    ('isDonationAccount' in value || 'accountGroupId' in value || 'accountingPeriodId' in value)
  ) {
    return true
  }

  return false
}

function shouldInheritPersonContext(
  value: Record<string, unknown>,
  parentContext: AnonymizationContext,
): boolean {
  if (parentContext.kind !== 'person') {
    return false
  }

  if ('current' in value || 'previous' in value || 'fields' in value) {
    return true
  }

  return (
    !('id' in value) &&
    !('personId' in value) &&
    !('domainIdentifier' in value) &&
    !('domainType' in value)
  )
}

function anonymizeGlobalSensitivePrimitive(
  key: string | undefined,
  value: unknown,
): { matched: boolean; value: unknown } {
  if (!key) {
    return { matched: false, value }
  }

  const normalizedKey = key.toLowerCase()

  if (
    normalizedKey === 'password' ||
    normalizedKey.endsWith('password') ||
    normalizedKey === 'token' ||
    normalizedKey.endsWith('token') ||
    normalizedKey === 'clientsecret' ||
    normalizedKey.endsWith('secret') ||
    normalizedKey.includes('apikey')
  ) {
    return {
      matched: true,
      value: `[redacted ${key}]`,
    }
  }

  return { matched: false, value }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function getOrCreateAlias(
  aliases: Map<string, number>,
  key: string,
  create: () => number,
): number {
  const existing = aliases.get(key)

  if (existing !== undefined) {
    return existing
  }

  const next = create()
  aliases.set(key, next)
  return next
}

function getOrCreateSharedAlias(
  aliases: Map<string, number>,
  keys: string[],
  create: () => number,
): number {
  for (const key of keys) {
    const existing = aliases.get(key)

    if (existing !== undefined) {
      for (const aliasKey of keys) {
        aliases.set(aliasKey, existing)
      }

      return existing
    }
  }

  const next = create()

  for (const key of keys) {
    aliases.set(key, next)
  }

  return next
}

function compact(values: Array<string | null>): string[] {
  return values.filter((value): value is string => value !== null)
}

function buildDomainAlias(value: Record<string, unknown>): string | null {
  const domainType = stringAliasPart(value.domainType)
  const domainIdentifier = stringAliasPart(value.domainIdentifier)

  return domainType && domainIdentifier ? `domain:${domainType}:${domainIdentifier}` : null
}

function buildNumberAlias(prefix: string, value: unknown): string | null {
  const normalized = numberAliasPart(value)
  return normalized ? `${prefix}:${normalized}` : null
}

function buildNumericLikeAlias(prefix: string, value: unknown): string | null {
  if (typeof value === 'number') {
    return `${prefix}:${value}`
  }

  if (typeof value === 'string' && /^\d+$/.test(value)) {
    return `${prefix}:${value}`
  }

  return null
}

function buildStringAlias(prefix: string, value: unknown): string | null {
  const normalized = stringAliasPart(value)
  return normalized ? `${prefix}:${normalized}` : null
}

function buildNameAlias(firstName: unknown, lastName: unknown): string | null {
  const normalizedFirstName = stringAliasPart(firstName)
  const normalizedLastName = stringAliasPart(lastName)

  return normalizedFirstName || normalizedLastName
    ? `name:${normalizedFirstName}:${normalizedLastName}`
    : null
}

function buildAddressAlias(value: Record<string, unknown>): string | null {
  const name = stringAliasPart(value.name)
  const street = stringAliasPart(value.street)
  const zip = stringAliasPart(value.zip)
  const city = stringAliasPart(value.city)

  return name || street || zip || city ? `address:${name}:${street}:${zip}:${city}` : null
}

function stringAliasPart(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null
}

function numberAliasPart(value: unknown): string | null {
  return typeof value === 'number' ? String(value) : null
}

function personNameValue(key: string, index: number): string {
  if (key === 'firstName' || key === 'vorname') {
    return `Person${index}`
  }

  if (key === 'lastName' || key === 'nachname' || key === 'birthName' || key === 'geburtsname') {
    return `Alias${index}`
  }

  if (key === 'nickname' || key === 'spitzname' || key === 'initials' || key === 'initialen') {
    return `P${index}`
  }

  if (key === 'title' || key === 'titel') {
    return `Person ${index}`
  }

  return `Anonymized ${key} ${index}`
}

function addressValue(key: string, index: number): string {
  if (key === 'street') {
    return `${index} Example Street`
  }

  if (key === 'zip' || key === 'postalcode') {
    return String(10000 + index).padStart(5, '0').slice(-5)
  }

  if (key === 'city') {
    return `City ${index}`
  }

  if (key === 'district') {
    return `District ${index}`
  }

  if (key === 'country') {
    return 'ZZ'
  }

  if (key === 'latitude' || key === 'latitudeLoose') {
    return syntheticCoordinate(index, 'latitude').toFixed(4)
  }

  if (key === 'longitude' || key === 'longitudeLoose') {
    return syntheticCoordinate(index, 'longitude').toFixed(4)
  }

  return `Anonymized ${key} ${index}`
}

function financeTextValue(key: string, index: number): string {
  if (key === 'documentNumber') {
    return `DOC-${String(index).padStart(4, '0')}`
  }

  if (key === 'identifier') {
    return `FIN-${String(index).padStart(8, '0')}`
  }

  if (key === 'transactionCode') {
    return `TX-${String(index).padStart(4, '0')}`
  }

  if (key === 'email') {
    return `finance${index}@example.invalid`
  }

  if (key === 'phone') {
    return syntheticPhone(index)
  }

  if (key === 'postalCode') {
    return String(20000 + index).padStart(5, '0').slice(-5)
  }

  if (key === 'street' || key === 'city') {
    return addressValue(key === 'street' ? 'street' : 'city', index)
  }

  if (key === 'personName') {
    return `Finance Person ${index}`
  }

  if (key === 'datevClientNumber' || key === 'datevConsultantNumber') {
    return String(100000 + index)
  }

  return `Anonymized ${key} ${index}`
}

function syntheticPhone(index: number): string {
  return `+49 555 010${String(index).padStart(3, '0')}`
}

function syntheticIdentifier(key: string, index: number): string {
  if (key === 'guid') {
    return `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`
  }

  return `${key}-${index}`
}

function syntheticDate(value: string, index: number): string {
  const month = ((index - 1) % 12) + 1
  const day = ((index - 1) % 28) + 1
  const date = `2000-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

  return value.includes('T') ? `${date}T12:00:00.000Z` : date
}

function syntheticCoordinate(index: number, kind: 'latitude' | 'longitude'): number {
  const base = kind === 'latitude' ? 50 : 8
  return base + index / 1000
}

function syntheticFinanceAmount(index: number): number {
  return 10_000 + index * 111
}
