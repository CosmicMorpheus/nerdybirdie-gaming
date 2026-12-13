/** True only in the test build (NBG_FIXTURES=1). */
declare const __NBG_FIXTURES__: boolean;
/** True on the test site build (NB_ENV=staging): never indexable, test-only features may appear. */
declare const __NB_STAGING__: boolean;
