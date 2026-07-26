package com.healthdog.app.localcoach

import android.content.Context
import com.healthdog.app.R
import java.security.KeyFactory
import java.security.Signature
import java.security.spec.X509EncodedKeySpec

class ModelManifestVerifier(context: Context) {
  private val publicKey = context.resources.openRawResource(R.raw.local_coach_manifest_public_key)
    .use { KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(it.readBytes())) }

  fun verify(manifest: ModelManifest): Boolean = Signature.getInstance("SHA256withECDSA").run {
    initVerify(publicKey)
    update(manifest.signedBytes())
    verify(manifest.signature)
  }
}
