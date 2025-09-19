import React, { useEffect, useMemo, useState } from "react";
import {
  Container,
  Row,
  Col,
  Button,
  Card,
  ListGroup,
  Badge,
  Form,
  Modal,
  Alert,
} from "react-bootstrap";
import { FaPlus, FaEdit, FaTrash, FaArrowLeft, FaSave } from "react-icons/fa";
import { TheoreticalBudget, Recurring, FiscalMonth, History } from "./types";
import { getCategoryIcon, generateRandom10DigitNumber } from "./helpers";
import BudgetForecastCard from "./BudgetForecastCard";
import { CategoryField, TagField, DescriptionField } from "./CommonFormFields";
import CurrencyInput from "./CurrencyInput";

interface TheoreticalBudgetEditorProps {
  budget: TheoreticalBudget;
  categories: string[];
  existingTags: string[];
  fiscalMonths: Record<string, FiscalMonth>;
  history: History[];
  onSave: (budget: TheoreticalBudget) => Promise<void>;
  onCancel: () => void;
}

const TheoreticalBudgetEditor: React.FC<TheoreticalBudgetEditorProps> = ({
  budget,
  categories,
  existingTags,
  fiscalMonths,
  history,
  onSave,
  onCancel,
}) => {
  const [editingBudget, setEditingBudget] = useState<TheoreticalBudget>({
    ...budget,
  });
  const [originalSnapshot, setOriginalSnapshot] = useState<string>(
    JSON.stringify(budget),
  );
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingItem, setEditingItem] = useState<Recurring | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [newItem, setNewItem] = useState<Recurring>({
    id: "",
    type: "Expense",
    category: "",
    tags: [],
    value: 0,
    description: "",
    userEmail: "",
    itemType: "recurring",
  });

  const handleSave = async () => {
    setSaving(true);
    setSaveSuccess(false);
    try {
      await onSave(editingBudget);
      setSaveSuccess(true);
      // After successful save, current editing state becomes the baseline
      setOriginalSnapshot(JSON.stringify(editingBudget));
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      console.error("Error saving budget:", error);
    } finally {
      setSaving(false);
    }
  };

  // Keep local editor state in sync with parent budget changes
  useEffect(() => {
    setEditingBudget({ ...budget });
    setOriginalSnapshot(JSON.stringify(budget));
  }, [budget]);

  const isDirty = useMemo(() => {
    try {
      return JSON.stringify(editingBudget) !== originalSnapshot;
    } catch {
      return true;
    }
  }, [editingBudget, originalSnapshot]);

  const handleBackClick = () => {
    if (isDirty) {
      setShowUnsavedModal(true);
    } else {
      onCancel();
    }
  };

  const handleSaveAndClose = async () => {
    await handleSave();
    onCancel();
  };

  const handleAddItem = () => {
    const itemToAdd: Recurring = {
      ...newItem,
      id: generateRandom10DigitNumber().toString(),
    };

    setEditingBudget({
      ...editingBudget,
      recurringItems: [...editingBudget.recurringItems, itemToAdd],
      lastModified: new Date().toISOString(),
    });

    // Reset form
    setNewItem({
      id: "",
      type: "Expense",
      category: "",
      tags: [],
      value: 0,
      description: "",
      userEmail: "",
      itemType: "recurring",
    });
    setShowAddModal(false);
  };

  const handleEditItem = (item: Recurring) => {
    setEditingItem({ ...item });
    setShowEditModal(true);
  };

  const handleUpdateItem = () => {
    if (!editingItem) return;

    setEditingBudget({
      ...editingBudget,
      recurringItems: editingBudget.recurringItems.map((item) =>
        item.id === editingItem.id ? editingItem : item,
      ),
      lastModified: new Date().toISOString(),
    });

    setEditingItem(null);
    setShowEditModal(false);
  };

  const handleDeleteItem = (itemId: string) => {
    if (!window.confirm("Are you sure you want to delete this item?")) {
      return;
    }

    setEditingBudget({
      ...editingBudget,
      recurringItems: editingBudget.recurringItems.filter(
        (item) => item.id !== itemId,
      ),
      lastModified: new Date().toISOString(),
    });
  };

  const handleBudgetNameChange = (name: string) => {
    setEditingBudget({
      ...editingBudget,
      name,
      lastModified: new Date().toISOString(),
    });
  };

  // Split items into Income and Expenses for display
  const incomeItems = editingBudget.recurringItems
    .filter((item) => item.type === "Income")
    .sort((a, b) => b.value - a.value);

  const expenseItems = editingBudget.recurringItems
    .filter((item) => item.type === "Expense")
    .sort((a, b) => b.value - a.value);

  return (
    <Container>
      <Row className="mb-4">
        <Col>
          <div className="d-flex align-items-center mb-3">
            <Button
              variant="outline-secondary"
              onClick={handleBackClick}
              className="me-3"
              disabled={saving}
            >
              <FaArrowLeft />
            </Button>
            <div className="flex-grow-1">
              <Form.Control
                type="text"
                value={editingBudget.name}
                onChange={(e) => handleBudgetNameChange(e.target.value)}
                className="fs-4 fw-bold border-0 p-0"
                style={{ backgroundColor: "transparent" }}
                placeholder="Budget Name"
              />
            </div>
            <Button
              variant="success"
              onClick={handleSave}
              className="ms-3"
              disabled={saving}
            >
              <FaSave className="me-2" />
              {saving ? "Saving..." : "Save Budget"}
            </Button>
          </div>
          <p className="text-muted">
            Edit your theoretical budget items and see the forecast update in
            real-time.
          </p>
        </Col>
      </Row>

      {saveSuccess && (
        <Row className="mb-3">
          <Col>
            <Alert
              variant="success"
              dismissible
              onClose={() => setSaveSuccess(false)}
            >
              ✅ Budget saved successfully!
            </Alert>
          </Col>
        </Row>
      )}

      <Row>
        <Col lg={8}>
          {/* Income Section */}
          <Card className="mb-4">
            <Card.Header className="d-flex justify-content-between align-items-center">
              <h5 className="mb-0 text-success">
                💰 Income ({incomeItems.length} items)
              </h5>
              <Button
                variant="outline-success"
                size="sm"
                onClick={() => {
                  setNewItem({ ...newItem, type: "Income" });
                  setShowAddModal(true);
                }}
                disabled={saving}
              >
                <FaPlus className="me-1" />
                Add Income
              </Button>
            </Card.Header>
            <Card.Body>
              {incomeItems.length === 0 ? (
                <p className="text-muted text-center py-3">
                  No income items yet
                </p>
              ) : (
                <ListGroup variant="flush">
                  {incomeItems.map((item) => (
                    <ListGroup.Item
                      key={item.id}
                      className="d-flex justify-content-between align-items-center"
                    >
                      <div>
                        <div className="d-flex align-items-center">
                          <span className="me-2">
                            {getCategoryIcon(item.category)}
                          </span>
                          <strong>{item.description}</strong>
                          <Badge bg="secondary" className="ms-2">
                            {item.category}
                          </Badge>
                        </div>
                        {item.tags.length > 0 && (
                          <div className="mt-1">
                            {item.tags.map((tag, index) => (
                              <Badge
                                key={index}
                                bg="light"
                                text="dark"
                                className="me-1"
                              >
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="d-flex align-items-center">
                        <span className="text-success fw-bold me-3">
                          +${item.value.toFixed(2)}
                        </span>
                        <Button
                          variant="outline-primary"
                          size="sm"
                          className="me-2"
                          onClick={() => handleEditItem(item)}
                        >
                          <FaEdit />
                        </Button>
                        <Button
                          variant="outline-danger"
                          size="sm"
                          onClick={() => handleDeleteItem(item.id)}
                        >
                          <FaTrash />
                        </Button>
                      </div>
                    </ListGroup.Item>
                  ))}
                </ListGroup>
              )}
            </Card.Body>
          </Card>

          {/* Expenses Section */}
          <Card className="mb-4">
            <Card.Header className="d-flex justify-content-between align-items-center">
              <h5 className="mb-0 text-danger">
                💸 Expenses ({expenseItems.length} items)
              </h5>
              <Button
                variant="outline-danger"
                size="sm"
                onClick={() => {
                  setNewItem({ ...newItem, type: "Expense" });
                  setShowAddModal(true);
                }}
                disabled={saving}
              >
                <FaPlus className="me-1" />
                Add Expense
              </Button>
            </Card.Header>
            <Card.Body>
              {expenseItems.length === 0 ? (
                <p className="text-muted text-center py-3">
                  No expense items yet
                </p>
              ) : (
                <ListGroup variant="flush">
                  {expenseItems.map((item) => (
                    <ListGroup.Item
                      key={item.id}
                      className="d-flex justify-content-between align-items-center"
                    >
                      <div>
                        <div className="d-flex align-items-center">
                          <span className="me-2">
                            {getCategoryIcon(item.category)}
                          </span>
                          <strong>{item.description}</strong>
                          <Badge bg="secondary" className="ms-2">
                            {item.category}
                          </Badge>
                        </div>
                        {item.tags.length > 0 && (
                          <div className="mt-1">
                            {item.tags.map((tag, index) => (
                              <Badge
                                key={index}
                                bg="light"
                                text="dark"
                                className="me-1"
                              >
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="d-flex align-items-center">
                        <span className="text-danger fw-bold me-3">
                          -${item.value.toFixed(2)}
                        </span>
                        <Button
                          variant="outline-primary"
                          size="sm"
                          className="me-2"
                          onClick={() => handleEditItem(item)}
                        >
                          <FaEdit />
                        </Button>
                        <Button
                          variant="outline-danger"
                          size="sm"
                          onClick={() => handleDeleteItem(item.id)}
                        >
                          <FaTrash />
                        </Button>
                      </div>
                    </ListGroup.Item>
                  ))}
                </ListGroup>
              )}
            </Card.Body>
          </Card>
        </Col>

        <Col lg={4}>
          {/* Budget Forecast */}
          <div className="sticky-top" style={{ top: "20px" }}>
            <BudgetForecastCard
              incomeItems={incomeItems}
              expenseItems={expenseItems}
              history={history}
              fiscalMonths={fiscalMonths}
            />
          </div>
        </Col>
      </Row>

      {/* Add Item Modal */}
      <Modal
        show={showAddModal}
        onHide={() => setShowAddModal(false)}
        size="lg"
      >
        <Modal.Header closeButton>
          <Modal.Title>Add {newItem.type} Item</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div>
            <Form.Group className="mb-3">
              <Form.Label>Type</Form.Label>
              <Form.Select
                value={newItem.type}
                onChange={(e) =>
                  setNewItem({ ...newItem, type: e.target.value })
                }
              >
                <option value="Income">Income</option>
                <option value="Expense">Expense</option>
              </Form.Select>
            </Form.Group>

            <CategoryField
              categoryValue={newItem.category}
              setCategoryValue={(category) =>
                setNewItem({ ...newItem, category })
              }
              categories={categories}
            />

            <TagField
              selectedTags={newItem.tags}
              setSelectedTags={(tags) => setNewItem({ ...newItem, tags })}
              existingTags={existingTags}
            />

            <Form.Group className="mb-3">
              <Form.Label>Amount</Form.Label>
              <CurrencyInput
                value={newItem.value.toString()}
                onChange={(e) =>
                  setNewItem({
                    ...newItem,
                    value: parseFloat(e.target.value.replace(/[$,]/g, "")) || 0,
                  })
                }
              />
            </Form.Group>

            <DescriptionField
              value={newItem.description}
              onChange={(description) =>
                setNewItem({ ...newItem, description })
              }
            />
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowAddModal(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleAddItem}>
            Add Item
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Edit Item Modal */}
      <Modal
        show={showEditModal}
        onHide={() => setShowEditModal(false)}
        size="lg"
      >
        <Modal.Header closeButton>
          <Modal.Title>Edit {editingItem?.type} Item</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {editingItem && (
            <div>
              <Form.Group className="mb-3">
                <Form.Label>Type</Form.Label>
                <Form.Select
                  value={editingItem.type}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, type: e.target.value })
                  }
                >
                  <option value="Income">Income</option>
                  <option value="Expense">Expense</option>
                </Form.Select>
              </Form.Group>

              <CategoryField
                categoryValue={editingItem.category}
                setCategoryValue={(category) =>
                  setEditingItem({ ...editingItem, category })
                }
                categories={categories}
              />

              <TagField
                selectedTags={editingItem.tags}
                setSelectedTags={(tags) =>
                  setEditingItem({ ...editingItem, tags })
                }
                existingTags={existingTags}
              />

              <Form.Group className="mb-3">
                <Form.Label>Amount</Form.Label>
                <CurrencyInput
                  value={editingItem.value.toString()}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      value:
                        parseFloat(e.target.value.replace(/[$,]/g, "")) || 0,
                    })
                  }
                />
              </Form.Group>

              <DescriptionField
                value={editingItem.description}
                onChange={(description) =>
                  setEditingItem({ ...editingItem, description })
                }
              />
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowEditModal(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleUpdateItem}>
            Update Item
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Unsaved Changes Modal */}
      <Modal
        show={showUnsavedModal}
        onHide={() => setShowUnsavedModal(false)}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title>Unsaved changes</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          You have unsaved changes. Do you want to save before leaving?
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="secondary"
            onClick={() => setShowUnsavedModal(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            variant="outline-danger"
            onClick={() => {
              setShowUnsavedModal(false);
              onCancel();
            }}
            disabled={saving}
          >
            Leave without saving
          </Button>
          <Button
            variant="primary"
            onClick={handleSaveAndClose}
            disabled={saving}
          >
            {saving ? "Saving..." : "Save and leave"}
          </Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
};

export default TheoreticalBudgetEditor;
