"""Seed script to populate 12 realistic customer-support help articles."""

from app.database import Base, SessionLocal, engine
from app.models import Article

SEED_ARTICLES: list[dict[str, str]] = [
    {
        "title": "How to update your billing method",
        "summary": "Add, remove, or change the default credit card or payment method on your account.",
        "category": "Billing",
        "body": (
            "You can update your payment method at any time from Account Settings > Billing.\n\n"
            "1. Sign in to your account and open Settings.\n"
            "2. Select the Billing tab and click 'Manage Payment Methods'.\n"
            "3. Click 'Add New Card' or select an existing card and choose 'Set as Default'.\n\n"
            "Changes apply immediately to your next invoice. If a recent charge failed, "
            "click 'Retry Payment' next to the unpaid invoice after updating your card."
        ),
    },
    {
        "title": "Understanding your monthly invoice and receipts",
        "summary": "Where to download PDF receipts, view itemized charges, and add tax IDs.",
        "category": "Billing",
        "body": (
            "Every billing cycle generates an itemized PDF invoice sent to your billing email.\n\n"
            "To download past invoices:\n"
            "1. Go to Settings > Billing > Invoice History.\n"
            "2. Click the download icon next to any statement.\n\n"
            "To include a company name or VAT/Tax ID on future invoices, update your "
            "Billing Details before your renewal date."
        ),
    },
    {
        "title": "Cancel or pause your subscription",
        "summary": "Step-by-step instructions to pause, downgrade, or cancel your plan without losing data.",
        "category": "Billing",
        "body": (
            "If you need a break, you can pause or cancel your subscription from Settings > Plan.\n\n"
            "1. Open Settings > Plan & Usage.\n"
            "2. Click 'Manage Subscription'.\n"
            "3. Choose 'Pause for 1–3 months' or 'Cancel Subscription'.\n\n"
            "Your access continues until the end of the current billing period, and your "
            "saved data remains archived for 90 days if you decide to return."
        ),
    },
    {
        "title": "Resetting your password",
        "summary": "Recover access if you forgot your password or did not receive the reset email.",
        "category": "Login Issues",
        "body": (
            "If you cannot sign in, request a password reset link from the login page.\n\n"
            "1. Click 'Forgot password?' on the sign-in screen.\n"
            "2. Enter the email address registered to your account.\n"
            "3. Check your inbox (and spam folder) for a message valid for 30 minutes.\n\n"
            "Still no email? Verify you are using the same email you signed up with, or "
            "check if your organization uses Single Sign-On (SSO)."
        ),
    },
    {
        "title": "Troubleshooting two-factor authentication (2FA)",
        "summary": "What to do if your authenticator code is rejected or you lost your phone.",
        "category": "Login Issues",
        "body": (
            "Two-factor codes are time-sensitive and expire every 30 seconds.\n\n"
            "Common fixes:\n"
            "- Ensure your phone's clock is set to automatic network time.\n"
            "- Use one of the 8-digit backup recovery codes saved when you enabled 2FA.\n\n"
            "If you lost both your device and backup codes, contact support with your "
            "account email and recent order or invoice number for identity verification."
        ),
    },
    {
        "title": "Changing your account email address",
        "summary": "Update your primary login email and transfer notifications safely.",
        "category": "Account",
        "body": (
            "You can change your primary email address from Profile Settings.\n\n"
            "1. Go to Settings > Profile.\n"
            "2. Click 'Edit' next to your current email address.\n"
            "3. Enter the new email and confirm with your current password.\n"
            "4. Click the verification link sent to the new address.\n\n"
            "Your old email remains active until the new address is verified."
        ),
    },
    {
        "title": "Managing team members and roles",
        "summary": "Invite teammates, adjust Admin/Editor/Viewer permissions, and remove inactive seats.",
        "category": "Account",
        "body": (
            "Workspace admins can manage team access under Settings > Team.\n\n"
            "- Admin: Full access to billing, security, and member management.\n"
            "- Editor: Can create, edit, and publish content.\n"
            "- Viewer: Read-only access.\n\n"
            "Removing a member frees up their seat immediately and revokes active sessions."
        ),
    },
    {
        "title": "Tracking your package and delivery estimates",
        "summary": "Find your carrier tracking number and understand standard vs. express shipping times.",
        "category": "Shipping",
        "body": (
            "Once your order leaves our warehouse, we email a tracking link within 24 hours.\n\n"
            "Estimated transit times:\n"
            "- Standard Shipping: 3–5 business days.\n"
            "- Express Shipping: 1–2 business days.\n"
            "- International: 7–14 business days depending on customs clearance.\n\n"
            "If tracking has not updated for more than 48 business hours, reach out with your order ID."
        ),
    },
    {
        "title": "Changing a shipping address after placing an order",
        "summary": "How to update your delivery address before your order ships.",
        "category": "Shipping",
        "body": (
            "You can edit your shipping address while your order status is 'Processing'.\n\n"
            "1. Open Orders > Order Details.\n"
            "2. If 'Edit Address' is visible, enter the corrected address and save.\n\n"
            "Once an order is marked 'Shipped', we cannot change the destination directly. "
            "In that case, use the carrier's delivery manager to request a hold or redirect."
        ),
    },
    {
        "title": "How to start a return or exchange",
        "summary": "30-day return eligibility, prepaid shipping labels, and exchange options.",
        "category": "Returns",
        "body": (
            "We accept returns within 30 days of delivery for unused items in original packaging.\n\n"
            "1. Visit Orders > Select the item > Click 'Request Return'.\n"
            "2. Choose whether you want a refund or an exchange.\n"
            "3. Print the prepaid return label and drop the package off within 7 days.\n\n"
            "Exchanges ship as soon as the return carrier scans your drop-off."
        ),
    },
    {
        "title": "Refund processing times and store credit",
        "summary": "When to expect funds back on your card, PayPal, or original payment method.",
        "category": "Returns",
        "body": (
            "Refunds are initiated within 2 business days after our warehouse inspects your return.\n\n"
            "Typical posting times:\n"
            "- Store credit: Instant once approved.\n"
            "- PayPal / Digital wallets: 1–3 business days.\n"
            "- Credit or debit cards: 5–7 business days depending on your bank.\n\n"
            "If more than 10 business days have passed, contact your bank with the refund reference ID."
        ),
    },
    {
        "title": "Reporting a damaged or missing item",
        "summary": "Get a fast replacement if your order arrived damaged or incomplete.",
        "category": "Returns",
        "body": (
            "We are sorry if your order did not arrive in perfect condition.\n\n"
            "Please submit a support ticket within 14 days of delivery and include:\n"
            "- Your order number\n"
            "- Which item is damaged or missing\n"
            "- A brief description (and photos if available)\n\n"
            "We will send a free replacement or issue a full refund right away."
        ),
    },
]


def seed_articles() -> int:
    """Insert seed articles if they do not already exist. Returns count inserted."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    inserted = 0
    try:
        existing_titles = {row[0] for row in db.query(Article.title).all()}
        for item in SEED_ARTICLES:
            if item["title"] not in existing_titles:
                db.add(Article(**item))
                inserted += 1
        db.commit()
    finally:
        db.close()
    return inserted


if __name__ == "__main__":
    count = seed_articles()
    print(f"Seeded {count} new article(s) (total catalog: {len(SEED_ARTICLES)}).")
