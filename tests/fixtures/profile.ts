const empty = { value: '' };
const unset = { value: null };

export const coreProfileContent = {
  address: { addressLine1: empty, addressLine2: empty, city: empty, state: empty, country: empty, postcode: empty },
  business: {
    primaryCategory: { value: { id: 1, token: 'fixture-category' } }, secondaryCategory: empty,
    secondaryCategoryId: 1, categoriesVersion: 1, myBusiness: empty, keywords: empty,
    companyLogoId: empty, companyName: empty, workingOn: unset, translatedPrimaryCategory: empty,
  },
  contact: {
    title: unset, firstName: { value: 'Fixture' }, lastName: { value: 'Member' }, phoneNumber: empty,
    mobileNumber: unset, homeNumber: unset, directNumber: unset, pagerNumber: unset, voicemailNumber: unset,
    tollfreeNumber: unset, faxNumber: empty, emailAddress: { value: 'member@example.test' }, websiteUrl: empty,
    displayName: { value: 'Fixture Member' }, profileImageId: empty, cmsProfileUrl: empty,
  },
  memberInfo: { chapter: { value: 'Fixture Chapter' }, dueDate: empty, username: { value: 'fixture-user' }, memberId: 1 },
  websiteDomain: 'example.test', gdprOptIn: false,
  socialBiography: {
    cityOfResidence: '', desire: '', hobbiesInterests: '', keyToSuccess: '', mySecret: '', pets: '',
    previousJobTypes: '', yearsInBusiness: 0, yearsOfResidence: 0,
  },
  userLocale: { userId: 1, languageId: 1, locale: 'en_US', orientation: 'ltr', timezone: 'UTC' },
  shareRevenueData: 'N',
};
