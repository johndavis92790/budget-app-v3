import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  Container,
  Row,
  Col,
  Card,
  Button,
  Modal,
  Form,
  Alert,
} from "react-bootstrap";
import { FaPlus, FaEdit, FaTrash, FaCopy } from "react-icons/fa";
import { ApiService } from "./api";
import { TheoreticalBudget, FiscalMonth, History } from "./types";
import FullPageSpinner from "./FullPageSpinner";
import TheoreticalBudgetEditor from "./TheoreticalBudgetEditor";

interface TheoreticalBudgetPageProps {
  apiService: ApiService | null;
  fiscalMonths: Record<string, FiscalMonth>;
  categories: string[];
  existingTags: string[];
  history: History[];
}

const TheoreticalBudgetPage: React.FC<TheoreticalBudgetPageProps> = ({
  apiService,
  fiscalMonths,
  categories,
  existingTags,
  history,
}) => {
  const { budgetId } = useParams<{ budgetId?: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [theoreticalBudgets, setTheoreticalBudgets] = useState<
    TheoreticalBudget[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [selectedBudget, setSelectedBudget] =
    useState<TheoreticalBudget | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [newBudgetName, setNewBudgetName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadTheoreticalBudgets = useCallback(
    async (attempt: number = 1) => {
      if (!apiService) return;

      const maxAttempts = 2;
      if (attempt === 1) setLoading(true);

      try {
        const budgets = await apiService.fetchTheoreticalBudgets();
        setTheoreticalBudgets(budgets);
        setError(null);
        setLoading(false);
      } catch (error) {
        console.error("Error loading theoretical budgets:", error);
        // Retry once after a brief delay to mitigate transient 429/5xx
        if (attempt < maxAttempts) {
          setTimeout(() => loadTheoreticalBudgets(attempt + 1), 500);
          return; // keep loading=true during retry window
        }
        // Final failure: only show banner if we have no cached budgets
        if (theoreticalBudgets.length === 0) {
          setError("Failed to load theoretical budgets");
        } else {
          setError(null);
        }
        setLoading(false);
      }
    },
    [apiService, theoreticalBudgets.length],
  );

  useEffect(() => {
    const loadBudgets = async () => {
      await loadTheoreticalBudgets(1);
    };
    loadBudgets();
  }, [loadTheoreticalBudgets]);

  // Handle URL parameter for direct budget access
  useEffect(() => {
    const handleUrlParams = async () => {
      if (budgetId === "new") {
        // Handle new budget creation
        const budgetName = searchParams.get("name");
        if (budgetName) {
          const emptyBudget: TheoreticalBudget = {
            id: `temp_${Date.now()}`,
            name: budgetName,
            createdDate: new Date().toISOString(),
            lastModified: new Date().toISOString(),
            recurringItems: [],
          };
          setSelectedBudget(emptyBudget);
          setShowEditor(true);
        } else {
          // No name provided, redirect to main page
          navigate("/theoretical-budgets");
        }
      } else if (budgetId && theoreticalBudgets.length > 0) {
        // Handle existing budget access
        const budget = theoreticalBudgets.find((b) => b.id === budgetId);
        if (budget) {
          setSelectedBudget(budget);
          setShowEditor(true);
        } else {
          setError(`Budget with ID ${budgetId} not found`);
          // Navigate back to main page if budget not found
          navigate("/theoretical-budgets");
        }
      } else if (!budgetId) {
        // No budget param present, ensure editor is closed
        setShowEditor(false);
        setSelectedBudget(null);
      }
    };

    handleUrlParams();
  }, [budgetId, theoreticalBudgets, navigate, searchParams]);

  const handleCreateFromCurrent = async () => {
    if (!newBudgetName.trim()) {
      setError("Please enter a budget name");
      return;
    }

    if (!apiService) {
      setError("Please log in to create theoretical budgets");
      return;
    }

    try {
      const newBudget =
        await apiService.duplicateCurrentRecurring(newBudgetName);
      await loadTheoreticalBudgets();
      setTheoreticalBudgets([...theoreticalBudgets, newBudget]);
      setShowCreateModal(false);
      setNewBudgetName("");
      setSuccess("Theoretical budget created successfully!");
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error("Error creating theoretical budget:", error);
      setError("Failed to create theoretical budget");
    }
  };

  const handleCreateEmpty = async () => {
    if (!newBudgetName.trim()) {
      setError("Please enter a budget name");
      return;
    }

    if (!apiService) {
      setError("Please log in to create theoretical budgets");
      return;
    }

    try {
      // Persist an empty budget immediately
      const newBudget = await apiService.createTheoreticalBudget(
        newBudgetName,
        [],
      );
      // Update local state and UI
      setTheoreticalBudgets([...theoreticalBudgets, newBudget]);
      setShowCreateModal(false);
      setNewBudgetName("");
      setSuccess("Theoretical budget created successfully!");
      setTimeout(() => setSuccess(null), 3000);
      // Navigate to the newly created budget editor
      navigate(`/theoretical-budgets/${newBudget.id}`);
    } catch (error) {
      console.error("Error creating empty theoretical budget:", error);
      setError("Failed to create theoretical budget");
    }
  };

  const handleEditBudget = async (budget: TheoreticalBudget) => {
    setSelectedBudget(budget);

    navigate(`/theoretical-budgets/${budget.id}`);
  };

  const handleDeleteBudget = async (budgetId: string) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this theoretical budget?",
      )
    ) {
      return;
    }

    if (!apiService) {
      setError("Please log in to delete theoretical budgets");
      return;
    }

    try {
      await apiService.deleteTheoreticalBudget(budgetId);
      await loadTheoreticalBudgets();
      setTheoreticalBudgets(
        theoreticalBudgets.filter((b) => b.id !== budgetId),
      );
      setSuccess("Theoretical budget deleted successfully!");
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error("Error deleting theoretical budget:", error);
      setError("Failed to delete theoretical budget");
    }
  };

  const handleSaveBudget = async (budget: TheoreticalBudget) => {
    if (!apiService) {
      setError("Please log in to save theoretical budgets");
      return;
    }

    try {
      let savedBudget: TheoreticalBudget;

      if (budget.id.startsWith("temp_")) {
        // Create new budget
        savedBudget = await apiService.createTheoreticalBudget(
          budget.name,
          budget.recurringItems,
        );
        await loadTheoreticalBudgets();
        setTheoreticalBudgets([...theoreticalBudgets, savedBudget]);
      } else {
        // Update existing budget
        savedBudget = await apiService.updateTheoreticalBudget(
          budget.id,
          budget.name,
          budget.recurringItems,
        );
        await loadTheoreticalBudgets();
        setTheoreticalBudgets(
          theoreticalBudgets.map((b) => (b.id === budget.id ? savedBudget : b)),
        );
      }

      // Update the selected budget with the saved data
      setSelectedBudget(savedBudget);
    } catch (error) {
      console.error("Error saving theoretical budget:", error);
      setError("Failed to save theoretical budget");
    }
  };

  const handleCloseEditor = () => {
    setShowEditor(false);
    setSelectedBudget(null);
    navigate("/theoretical-budgets");
  };

  const clearMessages = () => {
    setError(null);
    setSuccess(null);
  };

  if (loading) {
    return <FullPageSpinner />;
  }

  if (showEditor && selectedBudget) {
    return (
      <TheoreticalBudgetEditor
        budget={selectedBudget}
        categories={categories}
        existingTags={existingTags}
        fiscalMonths={fiscalMonths}
        history={history}
        onSave={handleSaveBudget}
        onCancel={handleCloseEditor}
      />
    );
  }

  return (
    <Container>
      <Row className="mb-4">
        <Col>
          <h2>Theoretical Budgets</h2>
          <p className="text-muted">
            Create and manage theoretical budgets to explore different financial
            scenarios without affecting your real recurring budget.
          </p>
        </Col>
        <Col xs="auto">
          <Button variant="primary" onClick={() => setShowCreateModal(true)}>
            <FaPlus className="me-2" />
            Create Budget
          </Button>
        </Col>
      </Row>

      {error && (
        <Alert variant="danger" dismissible onClose={clearMessages}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert variant="success" dismissible onClose={clearMessages}>
          {success}
        </Alert>
      )}

      {theoreticalBudgets.length === 0 ? (
        <Card>
          <Card.Body className="text-center py-5">
            <h5>No Theoretical Budgets Yet</h5>
            <p className="text-muted">
              Create your first theoretical budget to start exploring different
              financial scenarios.
            </p>
            <Button variant="primary" onClick={() => setShowCreateModal(true)}>
              <FaPlus className="me-2" />
              Create Your First Budget
            </Button>
          </Card.Body>
        </Card>
      ) : (
        <Row>
          {theoreticalBudgets.map((budget) => (
            <Col md={6} lg={4} key={budget.id} className="mb-4">
              <Card>
                <Card.Header>
                  <div className="d-flex justify-content-between align-items-center">
                    <h6 className="mb-0">{budget.name}</h6>
                    <div>
                      <Button
                        variant="outline-primary"
                        size="sm"
                        className="me-2"
                        onClick={() => handleEditBudget(budget)}
                      >
                        <FaEdit />
                      </Button>
                      <Button
                        variant="outline-danger"
                        size="sm"
                        onClick={() => handleDeleteBudget(budget.id)}
                      >
                        <FaTrash />
                      </Button>
                    </div>
                  </div>
                </Card.Header>
                <Card.Body>
                  <small className="text-muted">
                    Created: {new Date(budget.createdDate).toLocaleDateString()}
                  </small>
                  <br />
                  <small className="text-muted">
                    Modified:{" "}
                    {new Date(budget.lastModified).toLocaleDateString()}
                  </small>
                  <div className="mt-3">
                    <strong>Items: {budget.recurringItems.length}</strong>
                  </div>
                  <div className="mt-2">
                    <small className="text-success">
                      Income: $
                      {budget.recurringItems
                        .filter((item) => item.type === "Income")
                        .reduce((sum, item) => sum + item.value, 0)
                        .toFixed(2)}
                    </small>
                    <br />
                    <small className="text-danger">
                      Expenses: $
                      {budget.recurringItems
                        .filter((item) => item.type === "Expense")
                        .reduce((sum, item) => sum + item.value, 0)
                        .toFixed(2)}
                    </small>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      {/* Create Budget Modal */}
      <Modal show={showCreateModal} onHide={() => setShowCreateModal(false)}>
        <Modal.Header closeButton>
          <Modal.Title>Create Theoretical Budget</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <Form.Group className="mb-3">
              <Form.Label>Budget Name</Form.Label>
              <Form.Control
                type="text"
                placeholder="Enter budget name..."
                value={newBudgetName}
                onChange={(e) => setNewBudgetName(e.target.value)}
              />
            </Form.Group>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowCreateModal(false)}>
            Cancel
          </Button>
          <Button variant="outline-primary" onClick={handleCreateEmpty}>
            <FaPlus className="me-2" />
            Create Empty
          </Button>
          <Button variant="primary" onClick={handleCreateFromCurrent}>
            <FaCopy className="me-2" />
            Copy Current Budget
          </Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
};

export default TheoreticalBudgetPage;
