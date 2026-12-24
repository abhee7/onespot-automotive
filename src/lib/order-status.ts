/** What customers read for each order status. */
export const ORDER_STATUS_TEXT: Record<string, string> = {
  PENDING: "Received, waiting for confirmation",
  CONFIRMED: "Confirmed",
  PROCESSING: "Being prepared",
  SHIPPED: "Dispatched",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
};
