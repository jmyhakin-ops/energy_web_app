// Supabase Edge Function: M-Pesa C2B Callback (Multi-Station Non-Clashing)
// Receives payment confirmations from Safaricom Daraja v2/v1 C2B endpoints.
// Resolves station_id cleanly via:
//   1. ?station_id=<id> query parameter (recommended for multiple stations/customers)
//   2. Matching BusinessShortCode against stations.mpesa_shortcode OR stations.mpesa_till_number
//   3. AccountReference pattern (STN12, TP12, S12)

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

serve(async (req) => {
    try {
        const reqUrl = new URL(req.url);
        const queryStationRaw = reqUrl.searchParams.get("station_id");
        const queryStationId = queryStationRaw ? parseInt(queryStationRaw, 10) : null;

        const callbackData = await req.json();
        console.log("📥 C2B Callback Received:", JSON.stringify(callbackData));

        const transactionId = callbackData.TransID;
        const amount = parseFloat(callbackData.TransAmount);
        const phone = callbackData.MSISDN;
        const accountRef = callbackData.BillRefNumber || "";
        const businessShortCode = String(callbackData.BusinessShortCode || "").trim();
        const firstName = callbackData.FirstName || "";
        const middleName = callbackData.MiddleName || "";
        const lastName = callbackData.LastName || "";
        const customerName = [firstName, middleName, lastName].filter(Boolean).join(" ").trim();
        const transTime = callbackData.TransTime;

        if (!transactionId || !amount) {
            throw new Error("Missing required fields: TransID or TransAmount");
        }

        let transactionTime = new Date();
        if (transTime && transTime.length >= 14) {
            const year = transTime.substring(0, 4);
            const month = transTime.substring(4, 6);
            const day = transTime.substring(6, 8);
            const hour = transTime.substring(8, 10);
            const min = transTime.substring(10, 12);
            const sec = transTime.substring(12, 14);
            transactionTime = new Date(`${year}-${month}-${day}T${hour}:${min}:${sec}+03:00`);
        }

        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const supabase = createClient(supabaseUrl, supabaseServiceKey);

        // 1. Explicit ?station_id= query param prevents clashes across multiple stations/customers
        let stationId: number | null =
            queryStationId && Number.isFinite(queryStationId) && queryStationId > 0
                ? queryStationId
                : null;

        // 2. Auto-match Safaricom BusinessShortCode against configured stations
        if (!stationId && businessShortCode) {
            const { data: stationRows } = await supabase
                .from("stations")
                .select("station_id, mpesa_shortcode, mpesa_till_number")
                .eq("is_active", true);

            const matched = (stationRows || []).find(
                (s: any) =>
                    String(s.mpesa_shortcode || "").trim() === businessShortCode ||
                    String(s.mpesa_till_number || "").trim() === businessShortCode
            );
            if (matched) {
                stationId = Number(matched.station_id);
            }
        }

        // 3. AccountReference fallback (e.g., STN11 / TP11 / S11)
        if (!stationId && accountRef) {
            const stationMatch = accountRef.match(/(?:STN|TP|S)(\d+)/i);
            if (stationMatch) {
                stationId = parseInt(stationMatch[1], 10);
            }
        }

        const rowPayload = {
            mpesa_receipt: transactionId,
            phone: phone,
            amount: amount,
            transaction_time: transactionTime.toISOString(),
            account_reference: accountRef,
            customer_name: customerName || "Walk-In M-Pesa",
            is_linked: false,
            station_id: stationId,
        };

        const { error: insertError } = await supabase
            .from("c2b_transactions")
            .insert(rowPayload);

        if (insertError) {
            if (insertError.code === "23505") {
                console.log(`⚠️ Duplicate transaction ignored: ${transactionId}`);
            } else {
                console.error("❌ Failed to insert C2B transaction:", insertError);
                throw insertError;
            }
        } else {
            console.log(`✅ C2B Transaction saved: ${transactionId}, station=${stationId}, amount=${amount}`);
        }

        // Optional mirror to secondary/primary Supabase URL if configured in Edge secrets
        const mirrorUrl = Deno.env.get("PRIMARY_SUPABASE_URL");
        const mirrorKey = Deno.env.get("PRIMARY_SUPABASE_SERVICE_ROLE_KEY");
        if (mirrorUrl && mirrorKey && mirrorUrl !== supabaseUrl) {
            try {
                const mirrorClient = createClient(mirrorUrl, mirrorKey);
                await mirrorClient.from("c2b_transactions").insert(rowPayload);
            } catch (mirrorErr) {
                console.warn("⚠️ Secondary mirror skipped:", mirrorErr);
            }
        }

        return new Response(
            JSON.stringify({ ResultCode: 0, ResultDesc: "Accepted" }),
            { headers: { "Content-Type": "application/json" }, status: 200 }
        );
    } catch (error) {
        console.error("❌ C2B Callback error:", error);
        return new Response(
            JSON.stringify({ ResultCode: 0, ResultDesc: "Accepted" }),
            { headers: { "Content-Type": "application/json" }, status: 200 }
        );
    }
});
