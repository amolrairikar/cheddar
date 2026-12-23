# Email Inbox Setup

1. Create 3 labels/folders in your email inbox: transactions-pending, transactions-failed, and transactions-processed. You can use other names; enter the ones you chose during onboarding or under Settings > Account.

2. Set up the following email filtering rules for the banks/brokerages you use:

| Institution      | From address           | Filter Criteria | Apply label          |
|------------------|------------------------|------------------|----------------------|
| American Express | AmericanExpress@welcome.americanexpress.com       | Subject contains `Large Purchase Approved`      | transactions-pending |
| Capital One      | capitalone@notification.capitalone.com | Subject contains `A new transaction was charged to your account`         | transactions-pending |
| Capital One      | capitalone@notification.capitalone.com | Email body contains `recently credited your account`         | transactions-pending |
| Chase            | no.reply.alerts@chase.com      | Email body contains `You are receiving this alert because your transaction was more than the`            | transactions-pending |
| Venmo            | venmo@venmo.com        | Subject contains `paid`          | transactions-pending |
| Fidelity         | fidelity.alerts@fidelity.com   | Subject contains `Fidelity Alerts: Position Summary`     | transactions-pending |
