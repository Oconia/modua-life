// Synthetic identity data only. Older cached consent forms intentionally have no birth fields.
export async function fillConsultationIdentity(form, values={}) {
  const birth=form.locator('[name="birthDate"]');
  if(await birth.count()) {
    await birth.fill(values.birthDate||'1990-01-15');
    await form.locator('[name="residentRegistrationFirstDigit"]').fill(values.residentRegistrationFirstDigit||'1');
  }
}