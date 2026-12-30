package no.cie.varde.health

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/** Health Connect opens this from its permission screen. It must lead to the same policy as the Play listing. */
class PrivacyPolicyActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    try {
      startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(PRIVACY_URL)))
    } catch (_: ActivityNotFoundException) {
      // no browser
    }
    finish()
  }

  companion object {
    const val PRIVACY_URL = "https://cieas.no/varde/#privacy"
  }
}
