import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    try {
        const { packageName, sku, purchaseToken, isSubscription, userId } = await req.json();

        if (!packageName || !sku || !purchaseToken || !userId) {
            throw new Error("Missing required parameters");
        }

        // 1. Get Google Service Account from Environment Variable
        const serviceAccountJson = Deno.env.get("GOOGLE_SERVICE_ACCOUNT");
        if (!serviceAccountJson) {
            throw new Error("GOOGLE_SERVICE_ACCOUNT not set");
        }
        const serviceAccount = JSON.parse(serviceAccountJson);

        // 2. Get Google Access Token using Service Account (using raw JWT flow for simplicity in Edge Functions)
        const accessToken = await getGoogleAccessToken(serviceAccount);

        // 3. Verify Purchase with Google Play API
        const validationUrl = isSubscription
            ? `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/subscriptions/${sku}/tokens/${purchaseToken}`
            : `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/products/${sku}/tokens/${purchaseToken}`;

        const verifyResponse = await fetch(validationUrl, {
            headers: { Authorization: `Bearer ${accessToken}` },
        });

        if (!verifyResponse.ok) {
            const errorData = await verifyResponse.json();
            console.error("Google API Error:", errorData);
            throw new Error("Failed to verify purchase with Google");
        }

        const verificationData = await verifyResponse.json();
        console.log("Verification Success:", verificationData);

        // 4. Update User Profile in Supabase
        // isSubscription의 경우 expiryTimeMillis가 존재함
        let premiumUntil: string | null = null;
        if (isSubscription) {
            const expiryTimeMillis = parseInt(verificationData.expiryTimeMillis);
            premiumUntil = new Date(expiryTimeMillis).toISOString();
        } else {
            // 일회성 구매의 경우 (예: 영구권이면 null로 두거나 아주 먼 미래 설정)
            // 여기서는 일단 한 달 뒤로 설정 (테스트용 또는 월간 상품 가정)
            const date = new Date();
            date.setMonth(date.getMonth() + 1);
            premiumUntil = date.toISOString();
        }

        const supabaseClient = createClient(
            Deno.env.get("SUPABASE_URL") ?? "",
            Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
        );

        const { error: updateError } = await supabaseClient
            .from("profiles")
            .update({
                is_premium: true,
                premium_until: premiumUntil,
                updated_at: Date.now(),
            })
            .eq("user_id", userId);

        if (updateError) {
            throw updateError;
        }

        return new Response(JSON.stringify({ success: true, premiumUntil }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 200,
        });
    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400,
        });
    }
});

async function getGoogleAccessToken(serviceAccount: any) {
    const { client_email, private_key } = serviceAccount;
    const header = { alg: "RS256", typ: "JWT" };
    const now = Math.floor(Date.now() / 1000);
    const payload = {
        iss: client_email,
        sub: client_email,
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
        scope: "https://www.googleapis.com/auth/androidpublisher",
    };

    const encodedHeader = btoa(JSON.stringify(header));
    const encodedPayload = btoa(JSON.stringify(payload));
    const signatureInput = `${encodedHeader}.${encodedPayload}`;

    // Node-like Crypto is not fully available in Deno standard fetch, 
    // we'd use Deno.WebCrypto or a library. For brevity and accuracy in Edge Functions, 
    // simple JWT signatures usually require a library like `djwt`.
    // Using https://deno.land/x/djwt/mod.ts

    const { create, getNumericDate } = await import("https://deno.land/x/djwt@v2.7/mod.ts");

    // PEM format private key to CryptoKey
    const pemHeader = "-----BEGIN PRIVATE KEY-----";
    const pemFooter = "-----END PRIVATE KEY-----";
    const pemContents = private_key.replace(pemHeader, "").replace(pemFooter, "").replace(/\s/g, "");
    const binaryDerString = atob(pemContents);
    const binaryDer = new Uint8Array(binaryDerString.length);
    for (let i = 0; i < binaryDerString.length; i++) {
        binaryDer[i] = binaryDerString.charCodeAt(i);
    }

    const cryptoKey = await crypto.subtle.importKey(
        "pkcs8",
        binaryDer,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["sign"]
    );

    const jwt = await create(
        { alg: "RS256", typ: "JWT" },
        {
            iss: client_email,
            sub: client_email,
            aud: "https://oauth2.googleapis.com/token",
            iat: getNumericDate(0),
            exp: getNumericDate(3600),
            scope: "https://www.googleapis.com/auth/androidpublisher",
        },
        cryptoKey
    );

    const response = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
            assertion: jwt,
        }),
    });

    const data = await response.json();
    return data.access_token;
}
