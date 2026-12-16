BEGIN;

DROP POLICY IF EXISTS merchant_members_can_update_transactions
    ON public.transactions;

CREATE POLICY merchant_members_can_update_transactions
    ON public.transactions
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.merchant_users AS membership
            WHERE membership.merchant_id = transactions.merchant_id
              AND membership.user_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.merchant_users AS membership
            WHERE membership.merchant_id = transactions.merchant_id
              AND membership.user_id = (SELECT auth.uid())
        )
    );

COMMIT;