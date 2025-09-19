import { History, Recurring, TheoreticalBudget } from "./types";
import { API_URL, mmddyyyyToYyyyMmDd } from "./helpers";

/**
 * API service for all CRUD operations
 */
export class ApiService {
  private userEmail: string;

  constructor(userEmail: string) {
    this.userEmail = userEmail;
  }

  // Basic retry helper for transient failures (e.g., 429/5xx)
  private async fetchWithRetry(
    input: RequestInfo | URL,
    init?: RequestInit,
    retries = 2,
    backoffMs = 400,
  ): Promise<Response> {
    let attempt = 0;
    let lastError: any = null;
    while (attempt <= retries) {
      try {
        const resp = await fetch(input, init);
        if (resp.ok) return resp;
        // Retry on rate limit and server errors
        if (resp.status === 429 || resp.status >= 500) {
          lastError = new Error(`HTTP ${resp.status}: ${resp.statusText}`);
        } else {
          // Non-retryable error
          return resp;
        }
      } catch (err) {
        lastError = err;
      }

      if (attempt < retries) {
        const jitter = Math.floor(Math.random() * 100);
        const delay = backoffMs + jitter;
        await new Promise((r) => setTimeout(r, delay));
        backoffMs *= 2; // exponential backoff
      }
      attempt++;
    }
    throw lastError || new Error("Network error");
  }

  /**
   * Fetch all data from the API
   */
  async fetchData() {
    const response = await fetch(API_URL);
    if (!response.ok) {
      throw new Error(`Error: ${response.statusText}`);
    }
    const data = await response.json();

    // Process history data
    const processedHistory = data.history.map(
      (hist: History, index: number) => ({
        ...hist,
        value: Math.round(hist.value * 100) / 100,
        rowIndex: index + 2,
        date: mmddyyyyToYyyyMmDd(hist.date),
        hsaAmount: hist.hsaAmount
          ? Math.round(hist.hsaAmount * 100) / 100
          : null,
        hsaDate: hist.hsaDate ? mmddyyyyToYyyyMmDd(hist.hsaDate) : null,
        hsaNotes: hist.hsaNotes || null,
      }),
    );

    // Process recurring data
    const processedRecurring = data.recurring.map(
      (rec: Recurring, index: number) => ({
        ...rec,
        value: Math.round(rec.value * 100) / 100,
        rowIndex: index + 2,
      }),
    );

    return {
      history: processedHistory,
      recurring: processedRecurring,
      categories: data.categories || [],
      tags: data.tags || [],
      weeklyGoal: data.weeklyGoal,
      monthlyGoal: data.monthlyGoal,
      fiscalWeeks: data.fiscalWeeks || {},
      fiscalMonths: data.fiscalMonths || {},
    };
  }

  /**
   * Add a new item (History or Recurring)
   */
  async addItem(newItem: History | Recurring): Promise<boolean> {
    try {
      const itemWithEmail = {
        ...newItem,
        userEmail: this.userEmail,
      };

      console.log("addItem: ", itemWithEmail);
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(itemWithEmail),
      });

      if (!response.ok) {
        throw new Error(`Error: ${response.statusText}`);
      }

      const result = await response.json();
      console.log("Item added with ID:", result.id);
      return true;
    } catch (error) {
      console.error("Error adding item:", error);
      return false;
    }
  }

  /**
   * Update an existing item (History or Recurring)
   */
  async updateItem(updatedItem: History | Recurring): Promise<void> {
    const itemWithEmail = {
      ...updatedItem,
      userEmail: this.userEmail,
    };

    console.log("updatedItem: ", itemWithEmail);
    const response = await fetch(API_URL, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(itemWithEmail),
    });

    if (!response.ok) {
      throw new Error(`Error: ${response.statusText}`);
    }

    console.log("Item updated with ID: ", updatedItem.id);
  }

  /**
   * Delete an item (History or Recurring)
   */
  async deleteItem(item: History | Recurring): Promise<void> {
    const itemWithEmail = {
      ...item,
      userEmail: this.userEmail,
    };

    console.log("deleteItem: ", itemWithEmail);
    const response = await fetch(API_URL, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(itemWithEmail),
    });

    if (!response.ok) {
      throw new Error(`Error deleting item: ${response.statusText}`);
    }

    console.log("Item deleted with ID: ", item.id);
  }

  /**
   * Update weekly goal
   */
  async updateWeeklyGoal(value: number): Promise<void> {
    const response = await fetch(API_URL, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        itemType: "weeklyGoal",
        value: value,
        userEmail: this.userEmail,
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to update weekly goal");
    }
  }

  /**
   * Update monthly goal
   */
  async updateMonthlyGoal(value: number): Promise<void> {
    const response = await fetch(API_URL, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        itemType: "monthlyGoal",
        value: value,
        userEmail: this.userEmail,
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to update monthly goal");
    }
  }

  /**
   * Update both weekly and monthly goals
   */
  async updateGoals(weeklyGoal: number, monthlyGoal: number): Promise<void> {
    await Promise.all([
      this.updateWeeklyGoal(weeklyGoal),
      this.updateMonthlyGoal(monthlyGoal),
    ]);
  }

  // Theoretical Budgets API methods
  private get THEORETICAL_BUDGETS_URL() {
    return API_URL.replace("/expenses", "/theoreticalBudgets");
  }

  /**
   * Fetch all theoretical budgets
   */
  async fetchTheoreticalBudgets(): Promise<TheoreticalBudget[]> {
    const response = await this.fetchWithRetry(this.THEORETICAL_BUDGETS_URL);
    if (!response.ok) {
      throw new Error(`Error: ${response.statusText}`);
    }
    return await response.json();
  }

  /**
   * Create a new theoretical budget
   */
  async createTheoreticalBudget(
    name: string,
    recurringItems: Recurring[],
  ): Promise<TheoreticalBudget> {
    const response = await fetch(this.THEORETICAL_BUDGETS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        recurringItems,
        createdBy: this.userEmail,
      }),
    });

    if (!response.ok) {
      throw new Error(`Error: ${response.statusText}`);
    }

    return await response.json();
  }

  /**
   * Update an existing theoretical budget
   */
  async updateTheoreticalBudget(
    id: string,
    name: string,
    recurringItems: Recurring[],
  ): Promise<TheoreticalBudget> {
    const response = await fetch(`${this.THEORETICAL_BUDGETS_URL}/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        recurringItems,
      }),
    });

    if (!response.ok) {
      throw new Error(`Error: ${response.statusText}`);
    }

    return await response.json();
  }

  /**
   * Delete a theoretical budget
   */
  async deleteTheoreticalBudget(id: string): Promise<void> {
    const response = await fetch(`${this.THEORETICAL_BUDGETS_URL}/${id}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      throw new Error(`Error: ${response.statusText}`);
    }
  }

  /**
   * Create a theoretical budget by duplicating current recurring items
   */
  async duplicateCurrentRecurring(name: string): Promise<TheoreticalBudget> {
    const response = await fetch(
      `${this.THEORETICAL_BUDGETS_URL}/duplicate-current`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          createdBy: this.userEmail,
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`Error: ${response.statusText}`);
    }

    return await response.json();
  }
}
