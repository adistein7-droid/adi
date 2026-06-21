import { gql } from './lib/shopify-admin.mjs';

const query = `
  query {
    shop {
      enabledPresentmentCurrencies
      currencyCode
    }
    markets(first: 10) {
      edges {
        node {
          name
          enabled
          primary
          handle
          regions(first: 10) {
            edges {
              node {
                name
                ... on MarketRegionCountry {
                  code
                }
              }
            }
          }
        }
      }
    }
  }
`;

const data = await gql(query);
console.log(JSON.stringify(data, null, 2));
